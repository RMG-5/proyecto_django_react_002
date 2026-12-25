import { useEffect, useState, useRef, useCallback } from "react";
import { CheckCircle2, AlertCircle, X } from "lucide-react";

// Definición de la estructura de datos para el toast
export interface ToastData {
  mensaje: string;
  tipo: "success" | "error";
}

//
interface Props {
  toast: ToastData | null;
  onClose: () => void;
}

const DURACION_TOTAL = 4000; // 4 segundos

// Componente Toast para mostrar notificaciones temporales en la interfaz de usuario
export function Toast({ toast, onClose }: Props) {
  const [visible, setVisible] = useState(false);

  // Referencias para controlar el temporizador sin causar re-renders innecesarios
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tiempoInicioRef = useRef<number>(0);
  const tiempoRestanteRef = useRef<number>(DURACION_TOTAL);

  // Función para cerrar el toast con animación
  const cerrarConAnimacion = useCallback(() => {
    setVisible(false);
    setTimeout(() => {
      onClose();
    }, 400); // Debe coincidir con duration-400 de Tailwind
  }, [onClose]);

  // Inicia o reanuda la cuenta regresiva
  const iniciarTemporizador = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);

    tiempoInicioRef.current = Date.now();
    timerRef.current = setTimeout(() => {
      cerrarConAnimacion();
    }, tiempoRestanteRef.current);
  }, [cerrarConAnimacion]);

  // Pausa la cuenta regresiva y calcula cuánto tiempo queda
  const pausarTemporizador = () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
      const tiempoTranscurrido = Date.now() - tiempoInicioRef.current;
      tiempoRestanteRef.current = Math.max(
        0,
        tiempoRestanteRef.current - tiempoTranscurrido,
      );
    }
  };

  // Efecto para manejar la visibilidad del toast y reiniciar el temporizador cuando llega un nuevo toast
  useEffect(() => {
    if (!toast) {
      setVisible(false);
      return;
    }

    // Reiniciamos el tiempo restante cada vez que llega un toast nuevo
    tiempoRestanteRef.current = DURACION_TOTAL;

    const enterTimer = setTimeout(() => setVisible(true), 10);
    iniciarTemporizador();

    return () => {
      clearTimeout(enterTimer);
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [toast, iniciarTemporizador]);

  if (!toast) return null;

  const esError = toast.tipo === "error";

  return (
    <div
      onMouseEnter={pausarTemporizador}
      onMouseLeave={iniciarTemporizador}
      className={`fixed top-4 left-1/2 z-[60] w-[92%] max-w-sm -translate-x-1/2 transition-all duration-400 ease-in-out ${
        visible
          ? "translate-y-0 opacity-100"
          : "-translate-y-4 opacity-0 pointer-events-none"
      }`}
    >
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
        <button
          onClick={cerrarConAnimacion}
          className="rounded-lg p-1 hover:bg-white/20"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
