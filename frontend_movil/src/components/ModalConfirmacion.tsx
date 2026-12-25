import { AlertTriangle } from "lucide-react";

// Definición de las propiedades del componente ModalConfirmacion
interface Props {
  abierto: boolean;
  titulo: string;
  mensaje: string;
  textoConfirmar?: string;
  cargando?: boolean;
  onConfirmar: () => void;
  onCancelar: () => void;
}

// Componente ModalConfirmacion
export function ModalConfirmacion({
  abierto,
  titulo,
  mensaje,
  textoConfirmar = "Sí, cancelar",
  cargando = false,
  onConfirmar,
  onCancelar,
}: Props) {
  if (!abierto) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
      <div className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl">
        <div className="flex items-center gap-3 text-red-600">
          <div className="rounded-full bg-red-50 p-2.5">
            <AlertTriangle className="h-6 w-6" />
          </div>
          <h3 className="text-base font-bold text-slate-800">{titulo}</h3>
        </div>

        <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-slate-600">
          {mensaje}
        </p>

        <div className="mt-6 flex gap-3">
          <button
            type="button"
            disabled={cargando}
            onClick={onCancelar}
            className="w-1/2 rounded-xl bg-slate-100 py-3 text-xs font-bold text-slate-700 hover:bg-slate-200"
          >
            Volver
          </button>
          <button
            type="button"
            disabled={cargando}
            onClick={onConfirmar}
            className="w-1/2 rounded-xl bg-red-600 py-3 text-xs font-bold text-white hover:bg-red-700 disabled:opacity-50"
          >
            {cargando ? "Procesando..." : textoConfirmar}
          </button>
        </div>
      </div>
    </div>
  );
}
