import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  QrCode,
  PackageCheck,
  Inbox,
  PlusCircle,
  Clock,
  CheckCircle2,
  XCircle,
  RefreshCw,
  Wrench,
} from "lucide-react";
import api from "../api/axios";
import { useAuthStore } from "../store/authStore";
import type { Usuario } from "../store/authStore";
import { ModalMostrarToken } from "../components/ModalMostrarToken";
import {
  ModalSolicitudTrabajador,
  type ResguardoItem,
} from "../components/ModalSolicitudTrabajador";
import { ModalConfirmacion } from "../components/ModalConfirmacion";
import { Toast, type ToastData } from "../components/Toast";

// Definición de la estructura de datos para las órdenes en la vista móvil
interface DetalleOrden {
  id: number;
  insumo_nombre: string;
  numero_serie: string | null;
  cantidad: number;
}

// Definición de la estructura de datos para las órdenes en la vista móvil
interface OrdenMovil {
  id: number;
  tipo_movimiento: string;
  estatus: "PENDIENTE" | "APROBADA" | "COMPLETADA" | "RECHAZADA" | "CANCELADA";
  motivo: string;
  fecha_creacion: string;
  detalles?: DetalleOrden[];
}

// Componente principal de la vista del trabajador, mostrando resguardos, órdenes y opciones de solicitud
export function VistaTrabajador() {
  const { usuario, accessToken, setUsuario } = useAuthStore();

  const [resguardos, setResguardos] = useState<ResguardoItem[]>([]);
  const [ordenes, setOrdenes] = useState<OrdenMovil[]>([]);
  const [cargando, setCargando] = useState(true);
  const [toast, setToast] = useState<ToastData | null>(null);
  const [ordenIdFirma, setOrdenIdFirma] = useState<number | null>(null);
  const [modalSolicitud, setModalSolicitud] = useState(false);
  const [solicitudACancelar, setSolicitudACancelar] = useState<number | null>(
    null,
  );
  const [cancelando, setCancelando] = useState(false);
  const prioridadEstatus: Record<string, number> = {
    PENDIENTE: 1,
    COMPLETADA: 2,
    RECHAZADA: 3,
    CANCELADA: 4,
  };

  // Función para cargar los datos del usuario, resguardos y órdenes desde el backend
  const cargarDatos = useCallback(async () => {
    if (!accessToken) return;
    setCargando(true);
    try {
      const [perfilRes, resguardosRes, ordenesRes] = await Promise.all([
        api.get<Usuario>("/me"),
        api.get<ResguardoItem[]>("/mi-resguardo"),
        api.get<OrdenMovil[]>("/mis-ordenes?solo_activas=false"),
      ]);
      setUsuario(perfilRes.data);
      setResguardos(resguardosRes.data || []);
      setOrdenes(ordenesRes.data || []);
    } catch {
      setToast({ tipo: "error", mensaje: "Error al sincronizar tus datos." });
    } finally {
      setCargando(false);
    }
  }, [accessToken, setUsuario]);

  // Efecto para cargar los datos al montar el componente
  useEffect(() => {
    cargarDatos();
  }, [cargarDatos]);

  // Función para confirmar la cancelación de una orden, enviando la solicitud al backend y manejando el estado de la interfaz
  const confirmarCancelacion = async () => {
    if (!solicitudACancelar) return;
    const idCancelado = solicitudACancelar;
    setCancelando(true);
    try {
      await api.post(`/ordenes/${idCancelado}/cancelar`, {
        motivo_cancelacion: "Cancelada por el trabajador",
      });
      setSolicitudesLocalmenteCanceladas(idCancelado);
      setSolicitudACancelar(null);
      setCancelando(false);
      setToast({
        tipo: "success",
        mensaje: `Solicitud #${idCancelado} cancelada.`,
      });
    } catch (err: any) {
      setCancelando(false);
      setToast({
        tipo: "error",
        mensaje:
          err.response?.data?.detail || "No se pudo cancelar la solicitud.",
      });
    }
  };

  // Función para actualizar localmente el estado de las solicitudes canceladas sin necesidad de recargar desde el backend
  const setSolicitudesLocalmenteCanceladas = (idCancelado: number) => {
    setOrdenes((prev) =>
      prev.map((o) =>
        o.id === idCancelado ? { ...o, estatus: "CANCELADA" } : o,
      ),
    );
  };

  // Cálculo del valor total de los resguardos para mostrarlo en la interfaz
  const valorTotal = resguardos.reduce((acc, item) => {
    const precio = Number(item.valor_unitario) || 0;
    const cant = Number(item.cantidad) || 0;
    return acc + precio * cant;
  }, 0);

  // Filtrado de órdenes listas para firmar y solicitudes recientes para mostrar en la interfaz
  const ordenesListasParaFirmar = ordenes.filter(
    (o) => o.estatus === "APROBADA",
  );

  // Filtrado de las solicitudes recientes, limitando a las últimas 5 y excluyendo las aprobadas
  const solicitudesRecientes = [...ordenes]
  .filter((o) => o.estatus !== "APROBADA")
  .sort((a, b) => {
    const prioA = prioridadEstatus[a.estatus] ?? 99;
    const prioB = prioridadEstatus[b.estatus] ?? 99;
    if (prioA !== prioB) return prioA - prioB;
    // Si tienen el mismo estatus, mostrar la más reciente primero
    return (
      new Date(b.fecha_creacion).getTime() -
      new Date(a.fecha_creacion).getTime()
    );
  })
  .slice(0, 7);

  const resguardosOrdenados = [...resguardos].sort((a, b) => {
    const compCategoria = (a.categoria || "").localeCompare(
      b.categoria || "",
      "es-MX",
    );
    if (compCategoria !== 0) return compCategoria;
    return a.insumo_nombre.localeCompare(b.insumo_nombre, "es-MX");
  });

  return (
    <div className="space-y-5 pb-12">
      <Toast toast={toast} onClose={() => setToast(null)} />

      {/* BANNER ROJO DE ADEUDO */}
      {usuario?.tiene_adeudos_pendientes && (
        <div className="flex items-start gap-3 rounded-xl border border-red-300 bg-red-600 p-4 text-white shadow-md">
          <AlertTriangle className="h-6 w-6 shrink-0" />
          <div className="text-sm">
            <p className="font-bold">Adeudo Pendiente Registrado</p>
            <p className="opacity-95">
              Cuentas con herramienta extraviada sin saldar. Acude a oficina
              para regularizar tu estatus.
            </p>
          </div>
        </div>
      )}

      {/* ÓRDENES LISTAS PARA FIRMAR EN VENTANILLA */}
      {ordenesListasParaFirmar.length > 0 && (
        <div className="space-y-2.5">
          <h2 className="text-xs font-bold uppercase tracking-wider text-blue-700">
            Listo en Almacén para Recoger / Firmar (
            {ordenesListasParaFirmar.length})
          </h2>
          {ordenesListasParaFirmar.map((orden) => (
            <div
              key={orden.id}
              className="rounded-2xl bg-blue-600 p-4 text-white shadow-md"
            >
              <div className="flex items-center justify-between">
                <span className="rounded-md bg-white/20 px-2 py-0.5 text-xs font-bold">
                  Orden #{orden.id} • {orden.tipo_movimiento.replace("_", " ")}
                </span>
                <span className="text-xs text-blue-100">
                  {new Date(orden.fecha_creacion).toLocaleDateString("es-MX")}
                </span>
              </div>

              <p className="mt-2 text-sm font-medium text-blue-50">
                {orden.detalles
                  ?.map((d) => `${d.cantidad}x ${d.insumo_nombre}`)
                  .join(", ")}
              </p>

              <button
                onClick={() => setOrdenIdFirma(orden.id)}
                className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-white py-3 font-bold text-blue-700 shadow-sm active:scale-[0.99]"
              >
                <QrCode className="h-5 w-5" />
                Mostrar Código / QR para Firmar
              </button>
            </div>
          ))}
        </div>
      )}

      {/* RESUMEN DE VALOR ECONÓMICO + ACCIÓN RÁPIDA */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold uppercase text-slate-400">
              Valor Bajo Resguardo
            </p>
            <p className="text-2xl font-black text-slate-800">
              {cargando
                ? "Calculando..."
                : `$${valorTotal.toLocaleString("es-MX", {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })} MXN`}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={cargarDatos}
              title="Actualizar datos"
              className="rounded-full bg-slate-100 p-2.5 text-slate-600 active:bg-slate-200"
            >
              <RefreshCw
                className={`h-5 w-5 ${cargando ? "animate-spin" : ""}`}
              />
            </button>
            <div className="rounded-full bg-emerald-50 p-3 text-emerald-600">
              <PackageCheck className="h-7 w-7" />
            </div>
          </div>
        </div>

        <button
          onClick={() => setModalSolicitud(true)}
          className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 py-3 text-sm font-bold text-white active:bg-slate-800"
        >
          <PlusCircle className="h-4 w-4" />
          Solicitar Material o Reportar Falla
        </button>
      </div>

      {/* SECCIÓN MI EQUIPO ASIGNADO */}
      <section className="rounded-3xl border border-indigo-200 bg-gradient-to-b from-indigo-50/90 to-slate-100/80 p-4 shadow-sm">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-sm font-extrabold uppercase tracking-wider text-indigo-950">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-600 text-white">
              <Wrench className="h-4 w-4" />
            </span>
            Mi Equipo Asignado
          </h2>
          <span className="rounded-full bg-indigo-600 px-2.5 py-0.5 text-xs font-bold text-white">
            {resguardos.length}
          </span>
        </div>

        {cargando ? (
          <div className="rounded-2xl bg-white/80 p-8 text-center text-sm text-slate-500">
            Cargando equipo asignado...
          </div>
        ) : resguardos.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-indigo-200 bg-white/80 p-8 text-center">
            <Inbox className="h-10 w-10 text-indigo-300" />
            <p className="mt-2 font-semibold text-slate-700">
              Sin herramientas asignadas
            </p>
            <p className="mt-1 text-xs text-slate-400">
              Actualmente no tienes equipo o material bajo tu resguardo.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {resguardosOrdenados.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between rounded-2xl border border-indigo-100 bg-white p-4 shadow-xs"
              >
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-500">
                    {item.categoria}
                  </span>
                  <p className="font-bold text-slate-900">
                    {item.insumo_nombre}
                  </p>
                  <p className="mt-0.5 text-xs font-semibold text-indigo-700">
                    {item.numero_serie
                      ? `Serie: ${item.numero_serie}`
                      : `Cantidad: ${item.cantidad}`}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-400">
                    Entregado:{" "}
                    {new Date(item.fecha_entrega).toLocaleDateString("es-MX")}
                  </p>
                </div>
                <div className="text-right">
                  <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-extrabold text-slate-800">
                    $
                    {(Number(item.valor_unitario) || 0).toLocaleString("es-MX")}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* SEMÁFORO DE SOLICITUDES RECIENTES */}
      {solicitudesRecientes.length > 0 && (
        <div>
          <h2 className="mb-3 text-sm font-bold uppercase tracking-wider text-slate-500">
            Mis Solicitudes y Trámites
          </h2>
          <div className="space-y-3">
            {solicitudesRecientes.map((sol) => {
              const badge =
                sol.estatus === "PENDIENTE"
                  ? {
                      color: "bg-amber-100 text-amber-800",
                      icon: <Clock className="h-3.5 w-3.5" />,
                      texto: "Pendiente Oficina",
                    }
                  : sol.estatus === "COMPLETADA"
                    ? {
                        color: "bg-emerald-100 text-emerald-800",
                        icon: <CheckCircle2 className="h-3.5 w-3.5" />,
                        texto: "Entregada",
                      }
                    : sol.estatus === "CANCELADA"
                      ? {
                          color: "bg-slate-100 text-slate-600",
                          icon: <XCircle className="h-3.5 w-3.5" />,
                          texto: "Cancelada",
                        }
                      : {
                          color: "bg-red-100 text-red-800",
                          icon: <XCircle className="h-3.5 w-3.5" />,
                          texto: "Rechazada",
                        };

              return (
                <div
                  key={sol.id}
                  className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-500">
                      #{sol.id} • {sol.tipo_movimiento.replace("_", " ")}
                    </span>
                    <div className="flex items-center gap-2">
                      <span
                        className={`flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${badge.color}`}
                      >
                        {badge.icon}
                        {badge.texto}
                      </span>
                      {sol.estatus === "PENDIENTE" && (
                        <button
                          onClick={() => setSolicitudACancelar(sol.id)}
                          className="rounded-md bg-red-50 px-2 py-0.5 text-[11px] font-bold text-red-600 hover:bg-red-100"
                        >
                          Cancelar
                        </button>
                      )}
                    </div>
                  </div>

                  <p className="mt-2 text-sm font-semibold text-slate-800">
                    {sol.detalles
                      ?.map((d) => `${d.cantidad}x ${d.insumo_nombre}`)
                      .join(", ")}
                  </p>

                  {sol.motivo && (
                    <p className="mt-1 text-xs italic text-slate-500">
                      "{sol.motivo}"
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* MODAL FIRMA QR / PIN */}
      {ordenIdFirma && (
        <ModalMostrarToken
          ordenId={ordenIdFirma}
          onCerrar={() => {
            setOrdenIdFirma(null);
            cargarDatos();
          }}
        />
      )}

      {/* MODAL BUZÓN DE SOLICITUDES */}
      {modalSolicitud && usuario && (
        <ModalSolicitudTrabajador
          usuarioId={usuario.id}
          resguardos={resguardos}
          onCerrar={() => setModalSolicitud(false)}
          onExito={(msg) => {
            setModalSolicitud(false);
            if (msg) {
              setToast({ tipo: "success", mensaje: msg });
            }
            cargarDatos();
          }}
        />
      )}

      {/* MODAL CONFIRMACIÓN CANCELACIÓN */}
      <ModalConfirmacion
        abierto={solicitudACancelar !== null}
        titulo={`Cancelar Solicitud #${solicitudACancelar}`}
        mensaje="¿Seguro que deseas cancelar esta solicitud? Tendrás que crear una nueva si vuelves a necesitarla."
        cargando={cancelando}
        onConfirmar={confirmarCancelacion}
        onCancelar={() => setSolicitudACancelar(null)}
      />
    </div>
  );
}
