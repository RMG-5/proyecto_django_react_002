import { useEffect, useRef } from "react";
import { Html5Qrcode } from "html5-qrcode";

interface Props {
  onScan: (textoDecodificado: string) => void;
  onErrorCamara?: (mensaje: string) => void;
}

// Control global para evitar que React StrictMode abra 2 cámaras a la vez en Android
let instanciaActiva: Html5Qrcode | null = null;
let deteniendoInstancia: Promise<void> = Promise.resolve();

export function EscanerQR({ onScan, onErrorCamara }: Props) {
  const regionId = "qr-reader-container";
  const onScanRef = useRef(onScan);
  const onErrorRef = useRef(onErrorCamara);

  onScanRef.current = onScan;
  onErrorRef.current = onErrorCamara;

  useEffect(() => {
    let cancelado = false;

    const iniciarCamara = async () => {
      try {
        if (!window.isSecureContext) {
          throw new Error("INSECURE_CONTEXT");
        }

        // 1. Esperar a que cualquier cámara previa de StrictMode libere el hardware
        await deteniendoInstancia;
        if (cancelado) return;

        // Limpiar el contenedor por si quedó algún <video> huérfano
        const contenedor = document.getElementById(regionId);
        if (contenedor) contenedor.innerHTML = "";

        const html5QrCode = new Html5Qrcode(regionId, { verbose: false });
        instanciaActiva = html5QrCode;

        await html5QrCode.start(
          { facingMode: "environment" },
          {
            fps: 10,
            qrbox: (viewfinderWidth, viewfinderHeight) => {
              const minEdge = Math.min(viewfinderWidth, viewfinderHeight);
              const size = Math.max(180, Math.floor(minEdge * 0.7));
              return { width: size, height: size };
            },
          },
          (decodedText) => {
            if (cancelado) return;
            cancelado = true;
            deteniendoInstancia = html5QrCode
              .stop()
              .catch(() => {})
              .finally(() => {
                instanciaActiva = null;
                onScanRef.current(decodedText.trim());
              });
          },
          () => {}
        );
      } catch (err: any) {
        if (cancelado) return;
        console.error("Detalle error cámara:", err);
        const msg =
          err?.message === "INSECURE_CONTEXT"
            ? "La cámara requiere HTTPS o localhost. Usa el teclado PIN."
            : `No se pudo iniciar la cámara: ${err?.message || err}`;
        onErrorRef.current?.(msg);
      }
    };

    const timer = setTimeout(iniciarCamara, 250);

    return () => {
      cancelado = true;
      clearTimeout(timer);
      if (instanciaActiva) {
        const scanner = instanciaActiva;
        instanciaActiva = null;
        deteniendoInstancia = scanner.stop().catch(() => {});
      }
    };
  }, []);

  return (
    <div className="w-full overflow-hidden rounded-2xl border-2 border-emerald-500 bg-black">
      <div id={regionId} className="w-full" />
    </div>
  );
}