import { useEffect, useState } from "react";
import { KeyRound, Keyboard, QrCode, X, CheckCircle2 } from "lucide-react";
import api from "../api/axios";
import { EscanerQR } from "./EscanerQR";

export interface DetalleOrden {
  id: number;
  insumo_id: number;
  insumo_nombre: string;
  tipo_control: string;
  item_unico_id: number | null;
  numero_serie: string | null;
  cantidad: number;
}

export interface Orden {
  id: number;
  creado_por_id: number | null;
  tipo_movimiento: string;
  estatus: string;
  trabajador_origen_nombre: string | null;
  trabajador_destino_nombre: string | null;
  motivo: string;
  token_origen_validado: boolean;
  token_destino_validado: boolean;
  detalles: DetalleOrden[];
}

export interface ItemDisponible {
  id: number;
  insumo_id: number;
  numero_serie: string;
}

interface Props {
  orden: Orden;
  itemsDisponibles: ItemDisponible[];
  onCerrar: () => void;
  onValidado: (mensaje: string) => void;
}

export function ModalValidacionFirma({
  orden,
  itemsDisponibles,
  onCerrar,
  onValidado,
}: Props) {
  const [ordenActiva, setOrdenActiva] = useState<Orden>(orden);
  const [modoCaptura, setModoCaptura] = useState<"PIN" | "QR">("PIN");
  const [codigo, setCodigo] = useState("");
  const [seriesSeleccionadas, setSeriesSeleccionadas] = useState<
    Record<number, number>
  >({});
  const [mensajeError, setMensajeError] = useState("");
  const [avisoPaso, setAvisoPaso] = useState("");
  const [procesando, setProcesando] = useState(false);

  useEffect(() => {
    setOrdenActiva(orden);
  }, [orden]);

  // Se calcula siempre desde el estado real de la orden
  const rolFirmante: "ORIGEN" | "DESTINO" =
    ordenActiva.tipo_movimiento === "DEVOLUCION" ||
    (ordenActiva.tipo_movimiento === "TRASPASO" &&
      !ordenActiva.token_origen_validado)
      ? "ORIGEN"
      : "DESTINO";

  const nombreFirmante =
    rolFirmante === "ORIGEN"
      ? ordenActiva.trabajador_origen_nombre
      : ordenActiva.trabajador_destino_nombre;

  const enviarValidacion = async (codigoAValidar: string) => {
    if (codigoAValidar.length !== 6 || procesando) return;

    if (["ENTREGA", "REEMPLAZO_ROTURA"].includes(ordenActiva.tipo_movimiento)) {
      const faltantes = ordenActiva.detalles.filter(
        (d) =>
          d.tipo_control === "SERIE" &&
          !d.item_unico_id &&
          !seriesSeleccionadas[d.id],
      );
      if (faltantes.length > 0) {
        setMensajeError(
          `Selecciona el número de serie para: ${faltantes[0].insumo_nombre}`,
        );
        return;
      }
    }

    setProcesando(true);
    setMensajeError("");
    setAvisoPaso("");

    try {
      const { data: ordenActualizada } = await api.post<Orden>(
        `/ordenes/${ordenActiva.id}/validar-token`,
        {
          rol_firmante: rolFirmante,
          codigo_ingresado: codigoAValidar,
          series_asignadas: seriesSeleccionadas,
        },
      );

      // Si es traspaso y falta la firma del destino, actualizamos el modal al paso 2
      if (
        ordenActualizada.tipo_movimiento === "TRASPASO" &&
        !ordenActualizada.token_destino_validado
      ) {
        setOrdenActiva({
          ...ordenActualizada,
          token_origen_validado: true,
        });
        setCodigo("");
        setModoCaptura("PIN");
        setAvisoPaso(
          "Firma de ORIGEN validada. Ahora solicita el código de DESTINO.",
        );
      } else {
        onValidado(`Orden #${ordenActiva.id} validada y completada.`);
      }
    } catch (err: any) {
      setMensajeError(
        err.response?.data?.detail || "Código inválido o expirado",
      );
    } finally {
      setProcesando(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 sm:items-center">
      <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white p-6 sm:rounded-2xl">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-lg font-bold text-slate-800">
            <KeyRound className="h-5 w-5 text-emerald-600" />
            <span>
              Firma ({rolFirmante}) • Orden #{ordenActiva.id}
            </span>
          </div>
          <button onClick={onCerrar} className="rounded-lg p-1 text-slate-400">
            <X className="h-6 w-6" />
          </button>
        </div>

        {nombreFirmante && (
          <p className="mt-1 text-xs font-semibold text-blue-700">
            Trabajador que firma: {nombreFirmante}
          </p>
        )}

        {avisoPaso && (
          <div className="mt-3 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-bold text-emerald-800">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            <span>{avisoPaso}</span>
          </div>
        )}

        {["ENTREGA", "REEMPLAZO_ROTURA"].includes(
          ordenActiva.tipo_movimiento,
        ) &&
          ordenActiva.detalles.some(
            (d) => d.tipo_control === "SERIE" && !d.item_unico_id,
          ) && (
            <div className="mt-4 space-y-2 rounded-xl border border-amber-200 bg-amber-50 p-3">
              <p className="text-xs font-bold uppercase text-amber-800">
                Asigna el Número de Serie Físico:
              </p>
              {ordenActiva.detalles
                .filter((d) => d.tipo_control === "SERIE" && !d.item_unico_id)
                .map((det) => {
                  const opciones = itemsDisponibles.filter(
                    (i) => i.insumo_id === det.insumo_id,
                  );
                  return (
                    <div key={det.id}>
                      <label className="block text-xs font-semibold text-slate-700">
                        {det.insumo_nombre}:
                      </label>
                      <select
                        value={seriesSeleccionadas[det.id] || ""}
                        onChange={(e) =>
                          setSeriesSeleccionadas((prev) => ({
                            ...prev,
                            [det.id]: Number(e.target.value),
                          }))
                        }
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-2 text-sm font-semibold"
                      >
                        <option value="">-- Seleccionar Serie --</option>
                        {opciones.map((op) => (
                          <option key={op.id} value={op.id}>
                            SN: {op.numero_serie}
                          </option>
                        ))}
                      </select>
                    </div>
                  );
                })}
            </div>
          )}

        <div className="mt-4 grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => {
              setMensajeError("");
              setModoCaptura("PIN");
            }}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold ${
              modoCaptura === "PIN"
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-500"
            }`}
          >
            <Keyboard className="h-4 w-4" />
            Digitar PIN
          </button>
          <button
            type="button"
            onClick={() => {
              setMensajeError("");
              setModoCaptura("QR");
            }}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold ${
              modoCaptura === "QR"
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-500"
            }`}
          >
            <QrCode className="h-4 w-4" />
            Escanear QR
          </button>
        </div>

        {modoCaptura === "PIN" ? (
          <>
            <p className="mt-3 text-xs text-slate-500">
              Digita los 6 dígitos del trabajador ({rolFirmante.toLowerCase()}):
            </p>
            <input
              type="tel"
              maxLength={6}
              value={codigo}
              onChange={(e) => setCodigo(e.target.value.replace(/\D/g, ""))}
              placeholder="000000"
              className="mt-2 w-full rounded-2xl border-2 border-slate-300 py-3.5 text-center text-3xl font-black tracking-[0.4em] outline-none focus:border-emerald-600"
            />
          </>
        ) : (
          <div className="mt-3">
            <EscanerQR
              onScan={(texto) => {
                const limpio = texto.trim();
                if (limpio.length === 6 && !procesando) {
                  setCodigo(limpio);
                  enviarValidacion(limpio);
                }
              }}
              onErrorCamara={(msg) => {
                setMensajeError(msg);
                setModoCaptura("PIN");
              }}
            />
          </div>
        )}

        {mensajeError && (
          <p className="mt-2 text-center text-xs font-bold text-red-600">
            {mensajeError}
          </p>
        )}

        <div className="mt-5 flex gap-3">
          <button
            type="button"
            onClick={onCerrar}
            className="w-1/3 rounded-xl bg-slate-100 py-3.5 font-semibold text-slate-600"
          >
            Cancelar
          </button>

          <button
            type="button"
            onClick={() => enviarValidacion(codigo)}
            disabled={codigo.length !== 6 || procesando}
            className="w-2/3 rounded-xl bg-emerald-600 py-3.5 font-bold text-white disabled:opacity-40"
          >
            {procesando ? "Validando..." : "Confirmar"}
          </button>
        </div>
      </div>
    </div>
  );
}
