import { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { RefreshCw, X, ShieldCheck } from "lucide-react";
import api from "../api/axios";

interface Props {
  ordenId: number;
  onCerrar: () => void;
}

export function ModalMostrarToken({ ordenId, onCerrar }: Props) {
  const [codigo, setCodigo] = useState<string | null>(null);
  const [expira, setExpira] = useState<string | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");

  const solicitarToken = async () => {
    setCargando(true);
    setError("");
    try {
      const { data } = await api.post(`/ordenes/${ordenId}/generar-token`);
      const tokenActivo = data.token_destino || data.token_origen;
      const fechaExpiracion = data.token_destino_expira || data.token_origen_expira;

      setCodigo(tokenActivo);
      if (fechaExpiracion) {
        setExpira(
          new Date(fechaExpiracion).toLocaleTimeString("es-MX", {
            hour: "2-digit",
            minute: "2-digit",
          })
        );
      }
    } catch (err: any) {
      setError(err.response?.data?.detail || "Error al generar código");
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    solicitarToken();
  }, [ordenId]);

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
          Muestra este QR o dicta el código al almacenista para validar el movimiento:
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
              Válido por 10 minutos {expira ? `(hasta las ${expira})` : ""}
            </span>
          </div>
        )}

        <button
          onClick={solicitarToken}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-slate-100 py-3 font-semibold text-slate-700 active:bg-slate-200"
        >
          <RefreshCw className="h-4 w-4" />
          Generar nuevo código
        </button>
      </div>
    </div>
  );
}
