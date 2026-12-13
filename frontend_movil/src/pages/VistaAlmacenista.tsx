import { useEffect, useState } from "react";
import {
  CheckCircle2,
  ClipboardList,
  KeyRound,
  CheckCheck,
} from "lucide-react";
import api from "../api/axios";

interface DetalleOrden {
  id: number;
  insumo_nombre: string;
  tipo_control: string;
  numero_serie: string | null;
  cantidad: number;
}

interface Orden {
  id: number;
  tipo_movimiento: string;
  estatus: string;
  motivo: string;
  token_origen_validado: boolean;
  token_destino_validado: boolean;
  detalles: DetalleOrden[];
}

export function VistaAlmacenista() {
  const [ordenes, setOrdenes] = useState<Orden[]>([]);
  const [ordenActiva, setOrdenActiva] = useState<Orden | null>(null);
  const [rolFirmante, setRolFirmante] = useState<"ORIGEN" | "DESTINO">(
    "DESTINO",
  );
  const [codigo, setCodigo] = useState("");
  const [mensaje, setMensaje] = useState("");
  const [cargando, setCargando] = useState(true);

  const cargarOrdenes = () => {
    setCargando(true);
    api
      .get<Orden[]>("/ordenes/pendientes-almacen")
      .then((res) => setOrdenes(res.data))
      .finally(() => setCargando(false));
  };

  useEffect(() => {
    cargarOrdenes();
  }, []);

  const abrirValidacion = (orden: Orden) => {
    setOrdenActiva(orden);
    setCodigo("");
    setMensaje("");
    // Si es devolución o traspaso sin firma de origen, empezamos por ORIGEN
    if (
      orden.tipo_movimiento === "DEVOLUCION" ||
      (orden.tipo_movimiento === "TRASPASO" && !orden.token_origen_validado)
    ) {
      setRolFirmante("ORIGEN");
    } else {
      setRolFirmante("DESTINO");
    }
  };

  const confirmarToken = async () => {
    if (!ordenActiva || codigo.length !== 6) return;
    try {
      await api.post(`/ordenes/${ordenActiva.id}/validar-token`, {
        rol_firmante: rolFirmante,
        codigo_ingresado: codigo,
      });
      setOrdenActiva(null);
      cargarOrdenes();
    } catch (err: any) {
      setMensaje(err.response?.data?.detail || "Código inválido");
    }
  };

  return (
    <div className="space-y-4 pb-10">
      <div className="flex items-center justify-between">
        <h2 className="flex items-center gap-2 text-base font-bold text-slate-800">
          <ClipboardList className="h-5 w-5 text-blue-600" />
          Órdenes Listas en Almacén ({ordenes.length})
        </h2>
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
        ordenes.map((orden) => (
          <div
            key={orden.id}
            className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <span className="rounded-md bg-blue-50 px-2.5 py-1 text-xs font-bold text-blue-700">
                Orden #{orden.id} • {orden.tipo_movimiento}
              </span>
              {orden.tipo_movimiento === "TRASPASO" && (
                <span className="text-[11px] font-semibold text-amber-600">
                  Doble Firma ({orden.token_origen_validado ? "1/2" : "0/2"})
                </span>
              )}
            </div>

            <ul className="my-3 space-y-1.5 text-sm text-slate-700">
              {orden.detalles.map((d) => (
                <li key={d.id} className="flex justify-between">
                  <span>• {d.insumo_nombre}</span>
                  <span className="font-semibold text-slate-900">
                    {d.numero_serie ? `SN: ${d.numero_serie}` : `x${d.cantidad}`}
                  </span>
                </li>
              ))}
            </ul>

            <button
              onClick={() => abrirValidacion(orden)}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 py-3 font-bold text-white shadow-sm active:bg-emerald-700"
            >
              <CheckCircle2 className="h-5 w-5" />
              Validar con Código
            </button>
          </div>
        ))
      )}

      {/* MODAL CAPTURA DE TOKEN */}
      {ordenActiva && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 sm:items-center">
          <div className="w-full max-w-md rounded-t-3xl bg-white p-6 sm:rounded-2xl">
            <div className="flex items-center gap-2 text-lg font-bold text-slate-800">
              <KeyRound className="h-5 w-5 text-emerald-600" />
              Validar Firma ({rolFirmante})
            </div>

            <p className="mt-1 text-sm text-slate-500">
              Ingresa los 6 dígitos que aparecen en el celular del trabajador (
              {rolFirmante.toLowerCase()}):
            </p>

            <input
              type="tel"
              maxLength={6}
              value={codigo}
              onChange={(e) => setCodigo(e.target.value.replace(/\D/g, ""))}
              placeholder="000000"
              className="mt-4 w-full rounded-2xl border-2 border-slate-300 py-4 text-center text-3xl font-black tracking-[0.4em] outline-none focus:border-emerald-600"
            />

            {mensaje && (
              <p className="mt-2 text-center text-sm font-medium text-red-600">
                {mensaje}
              </p>
            )}

            <div className="mt-5 flex gap-3">
              <button
                onClick={() => setOrdenActiva(null)}
                className="w-1/3 rounded-xl bg-slate-100 py-3.5 font-semibold text-slate-600"
              >
                Cancelar
              </button>
              <button
                onClick={confirmarToken}
                disabled={codigo.length !== 6}
                className="w-2/3 rounded-xl bg-emerald-600 py-3.5 font-bold text-white disabled:opacity-40"
              >
                Confirmar Movimiento
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
