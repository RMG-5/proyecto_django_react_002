import { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { RefreshCw, X, ShieldCheck } from "lucide-react";
import api from "../api/axios";

// Definición de las propiedades del componente ModalMostrarToken
interface Props {
  ordenId: number;
  onCerrar: () => void;
}

// Componente ModalMostrarToken para mostrar un token QR y su código asociado
export function ModalMostrarToken({ ordenId, onCerrar }: Props) {
  const [codigo, setCodigo] = useState<string | null>(null);
  const [segundosRestantes, setSegundosRestantes] = useState<number | null>(
    null,
  );
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");

  // Función para solicitar un nuevo token desde la API
  const solicitarToken = async () => {
    setCargando(true);
    setError("");
    try {
      const { data } = await api.post(`/ordenes/${ordenId}/generar-token`);
      const tokenActivo = data.token_destino || data.token_origen;
      const fechaExpiracion =
        data.token_destino_expira || data.token_origen_expira;

      setCodigo(tokenActivo);
      if (fechaExpiracion) {
        const diffSeg = Math.max(
          0,
          Math.floor((new Date(fechaExpiracion).getTime() - Date.now()) / 1000),
        );
        setSegundosRestantes(diffSeg);
      } else {
        setSegundosRestantes(600); // 10 min por defecto si no viene fecha
      }
    } catch (err: any) {
      setError(err.response?.data?.detail || "Error al generar código");
    } finally {
      setCargando(false);
    }
  };

  // Efecto para solicitar un token cuando el componente se monta o cambia el ordenId
  useEffect(() => {
    solicitarToken();
  }, [ordenId]);

  useEffect(() => {
    if (segundosRestantes === null || segundosRestantes <= 0) return;

    const intervalo = setInterval(() => {
      setSegundosRestantes((prev) => (prev && prev > 0 ? prev - 1 : 0));
    }, 1000);

    return () => clearInterval(intervalo);
  }, [segundosRestantes]);

  const minutos = Math.floor((segundosRestantes ?? 0) / 60);
  const segundos = String((segundosRestantes ?? 0) % 60).padStart(2, "0");
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div className="w-full max-w-sm rounded-2xl bg-white p-6 text-center shadow-2xl">
        <div className="flex items-center justify-between border-b pb-3">
          <span className="flex items-center gap-2 font-bold text-slate-800">
            <ShieldCheck className="h-5 w-5 text-emerald-600" />
            Firma Orden #{ordenId}
          </span>
          <button
            onClick={onCerrar}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
          >
            <X className="h-6 w-6" />
          </button>
        </div>

        <p className="mt-3 text-sm text-slate-600">
          Muestra este QR o dicta el código al almacenista para validar el
          movimiento:
        </p>

        {cargando ? (
          <div className="my-10 text-slate-500">Generando token seguro...</div>
        ) : error ? (
          <div className="my-6 rounded-lg bg-red-50 p-3 text-sm text-red-600">
            {error}
          </div>
        ) : (
          <div className="my-6 flex flex-col items-center">
            <div className="rounded-xl border-2 border-slate-200 bg-white p-4 shadow-inner">
              <QRCodeSVG value={codigo || ""} size={180} />
            </div>

            <div className="mt-5 text-4xl font-black tracking-[0.35em] text-slate-900">
              {codigo}
            </div>
            <span className="mt-1 text-xs font-medium text-amber-600">
              {segundosRestantes === 0 ? (
                <span className="mt-2 text-xs font-bold text-red-600">
                  Código expirado. Genera uno nuevo.
                </span>
              ) : (
                <span className="mt-2 text-xs font-bold text-amber-600">
                  Expira en {minutos}:{segundos}
                </span>
              )}
            </span>
          </div>
        )}

        <button
          disabled={cargando}
          onClick={solicitarToken}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-slate-100 py-3 font-semibold text-slate-700 active:bg-slate-200 disabled:opacity-50"
        >
          <RefreshCw className={`h-4 w-4 ${cargando ? "animate-spin" : ""}`} />
          {cargando ? "Generando..." : "Generar nuevo código"}
        </button>
      </div>
    </div>
  );
}
