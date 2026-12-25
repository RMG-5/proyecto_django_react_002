import { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  ClipboardList,
  CheckCheck,
  ArrowLeftRight,
  RefreshCw,
  Trash2,
} from "lucide-react";
import api from "../api/axios";
import { useAuthStore } from "../store/authStore";
import {
  ModalValidacionFirma,
  type Orden,
  type ItemDisponible,
} from "../components/ModalValidacionFirma";
import { ModalTraspasoDirecto } from "../components/ModalTraspasoDirecto";
import { ModalConfirmacion } from "../components/ModalConfirmacion";
import { Toast, type ToastData } from "../components/Toast";

// Componente principal de la vista del almacenista, que muestra las órdenes pendientes y permite su gestión
export function VistaAlmacenista() {
  const { usuario } = useAuthStore();
  const [ordenes, setOrdenes] = useState<Orden[]>([]);
  const [itemsDisponibles, setItemsDisponibles] = useState<ItemDisponible[]>(
    [],
  );
  const [cargando, setCargando] = useState(true);
  const [toast, setToast] = useState<ToastData | null>(null);
  const [ordenActiva, setOrdenActiva] = useState<Orden | null>(null);
  const [modalTraspaso, setModalTraspaso] = useState(false);
  const [ordenACancelar, setOrdenACancelar] = useState<number | null>(null);
  const [cancelando, setCancelando] = useState(false);

  // Función para cargar las órdenes pendientes y los items disponibles desde el backend
  const cargarDatos = useCallback(async () => {
    setCargando(true);
    try {
      const [ordenesRes, itemsRes] = await Promise.all([
        api.get<Orden[]>("/ordenes/pendientes-almacen"),
        api.get<ItemDisponible[]>("/catalogo/items-disponibles"),
      ]);
      // Evita duplicados si el backend llegara a devolver registros repetidos
      const unicas = Array.from(
        new Map(ordenesRes.data.map((o: Orden) => [o.id, o])).values(),
      );
      setOrdenes(unicas);
      setItemsDisponibles(itemsRes.data);
    } catch {
      setToast({
        tipo: "error",
        mensaje: "Error al sincronizar órdenes de ventanilla.",
      });
    } finally {
      setCargando(false);
    }
  }, []);

  // Efecto para cargar los datos al montar el componente
  useEffect(() => {
    cargarDatos();
  }, [cargarDatos]);

  // Función para confirmar la cancelación de una orden, enviando la solicitud al backend y manejando el estado de la interfaz
  const confirmarCancelacion = async () => {
    if (!ordenACancelar) return;
    setCancelando(true);
    try {
      await api.post(`/ordenes/${ordenACancelar}/cancelar`, {
        motivo_cancelacion: "Cancelada por almacenista en ventanilla",
      });
      setToast({
        tipo: "success",
        mensaje: `Orden #${ordenACancelar} cancelada.`,
      });
      setOrdenACancelar(null);
      await cargarDatos();
    } catch (err: any) {
      setToast({
        tipo: "error",
        mensaje: err.response?.data?.detail || "No se pudo cancelar la orden.",
      });
    } finally {
      setCancelando(false);
    }
  };

  return (
    <div className="space-y-4 pb-12">
      <Toast toast={toast} onClose={() => setToast(null)} />

      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-base font-bold text-slate-800">
          <ClipboardList className="h-5 w-5 text-blue-600" />
          <span>Ventanilla</span>
          <span className="rounded-full bg-blue-100 px-2.5 py-0.5 text-xs font-extrabold text-blue-700">
            {cargando ? "..." : ordenes.length}
          </span>
        </h2>

        <div className="flex items-center gap-2">
          <button
            onClick={cargarDatos}
            title="Refrescar órdenes"
            className="rounded-xl border border-slate-200 bg-white p-2.5 text-slate-600 shadow-sm active:bg-slate-100"
          >
            <RefreshCw
              className={`h-4 w-4 ${cargando ? "animate-spin" : ""}`}
            />
          </button>
          <button
            onClick={() => setModalTraspaso(true)}
            className="flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2.5 text-xs font-bold text-white shadow-sm active:bg-slate-800"
          >
            <ArrowLeftRight className="h-4 w-4" />
            Traspaso Directo
          </button>
        </div>
      </div>

      {cargando ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-400">
          Buscando órdenes pendientes...
        </div>
      ) : ordenes.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
          <CheckCheck className="h-10 w-10 text-emerald-400" />
          <p className="mt-2 font-semibold text-slate-700">
            Todo al día en ventanilla
          </p>
          <p className="mt-1 text-xs text-slate-400">
            No hay órdenes pendientes de validación en este momento.
          </p>
        </div>
      ) : (
        ordenes.map((orden) => {
          const puedeCancelar =
            orden.creado_por_id === usuario?.id ||
            usuario?.rol === "ADMINISTRADOR";

          return (
            <div
              key={orden.id}
              className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
            >
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <span className="rounded-md bg-blue-50 px-2.5 py-1 text-xs font-bold text-blue-700">
                  Orden #{orden.id} • {orden.tipo_movimiento.replace("_", " ")}
                </span>
                <div className="flex items-center gap-2">
                  {orden.tipo_movimiento === "TRASPASO" && (
                    <span className="text-[11px] font-semibold text-amber-600">
                      Firma ({orden.token_origen_validado ? "1/2" : "0/2"})
                    </span>
                  )}
                  {puedeCancelar && (
                    <button
                      onClick={() => setOrdenACancelar(orden.id)}
                      title="Cancelar orden"
                      className="rounded-lg p-1 text-red-500 hover:bg-red-50"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>

              <div className="mt-2 text-xs text-slate-500">
                {orden.trabajador_origen_nombre && (
                  <p>
                    <strong className="text-slate-700">Entrega:</strong>{" "}
                    {orden.trabajador_origen_nombre}
                  </p>
                )}
                {orden.trabajador_destino_nombre && (
                  <p>
                    <strong className="text-slate-700">Recibe:</strong>{" "}
                    {orden.trabajador_destino_nombre}
                  </p>
                )}
              </div>

              <ul className="my-3 space-y-1.5 text-sm text-slate-700">
                {orden.detalles?.map((d) => (
                  <li key={d.id} className="flex justify-between">
                    <span>• {d.insumo_nombre}</span>
                    <span className="font-semibold text-slate-900">
                      {d.numero_serie
                        ? `SN: ${d.numero_serie}`
                        : d.tipo_control === "SERIE"
                          ? "Serie por asignar"
                          : `x${d.cantidad}`}
                    </span>
                  </li>
                ))}
              </ul>

              <button
                onClick={() => setOrdenActiva(orden)}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 py-3 font-bold text-white shadow-sm active:bg-emerald-700"
              >
                <CheckCircle2 className="h-5 w-5" />
                Despachar / Validar Firma
              </button>
            </div>
          );
        })
      )}

      {/* MODAL VALIDACIÓN DE FIRMA */}
      {ordenActiva && (
        <ModalValidacionFirma
          orden={ordenActiva}
          itemsDisponibles={itemsDisponibles}
          onCerrar={() => setOrdenActiva(null)}
          onValidado={(msg) => {
            setOrdenActiva(null);
            setToast({ tipo: "success", mensaje: msg });
            cargarDatos();
          }}
        />
      )}

      {/* MODAL TRASPASO DIRECTO */}
      {modalTraspaso && (
        <ModalTraspasoDirecto
          onCerrar={() => setModalTraspaso(false)}
          onOrdenCreada={(nuevaOrden) => {
            setModalTraspaso(false);
            cargarDatos();
            setOrdenActiva(nuevaOrden);
          }}
        />
      )}

      {/* MODAL CONFIRMACIÓN CANCELAR */}
      <ModalConfirmacion
        abierto={ordenACancelar !== null}
        titulo={`Cancelar Orden #${ordenACancelar}`}
        mensaje="Esta acción anulará la orden en ventanilla. ¿Deseas continuar?"
        cargando={cancelando}
        onConfirmar={confirmarCancelacion}
        onCancelar={() => setOrdenACancelar(null)}
      />
    </div>
  );
}
