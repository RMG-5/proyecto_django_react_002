import { useEffect } from "react";
import { CheckCircle2, AlertCircle, X } from "lucide-react";

export interface ToastData {
  mensaje: string;
  tipo: "success" | "error";
}

interface Props {
  toast: ToastData | null;
  onClose: () => void;
}

export function Toast({ toast, onClose }: Props) {
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(onClose, 3500);
    return () => clearTimeout(timer);
  }, [toast, onClose]);

  if (!toast) return null;

  const esError = toast.tipo === "error";

  return (
    <div className="fixed top-4 left-1/2 z-[60] w-[92%] max-w-sm -translate-x-1/2 animate-fade-in">
      <div
        className={`flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-xs font-bold shadow-lg ${
          esError
            ? "border-red-200 bg-red-600 text-white"
            : "border-emerald-200 bg-emerald-600 text-white"
        }`}
      >
        <div className="flex items-center gap-2">
          {esError ? (
            <AlertCircle className="h-5 w-5 shrink-0" />
          ) : (
            <CheckCircle2 className="h-5 w-5 shrink-0" />
          )}
          <span>{toast.mensaje}</span>
        </div>
        <button onClick={onClose} className="rounded-lg p-1 hover:bg-white/20">
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
