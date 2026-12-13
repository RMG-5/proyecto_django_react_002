import { useEffect, useRef } from "react";
import { Html5Qrcode } from "html5-qrcode";

interface Props {
  onScan: (textoDecodificado: string) => void;
  onErrorCamara?: (mensaje: string) => void;
}

export function EscanerQR({ onScan, onErrorCamara }: Props) {
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const regionId = "qr-reader-container";

  useEffect(() => {
    const html5QrCode = new Html5Qrcode(regionId);
    scannerRef.current = html5QrCode;
    let activo = true;

    html5QrCode
      .start(
        { facingMode: "environment" },
        {
          fps: 10,
          qrbox: { width: 220, height: 220 },
        },
        (decodedText) => {
          if (!activo) return;
          activo = false;

          if (html5QrCode.getState() === 2) {
            html5QrCode
              .stop()
              .then(() => html5QrCode.clear())
              .catch(() => {})
              .finally(() => onScan(decodedText.trim()));
          } else {
            onScan(decodedText.trim());
          }
        },
        () => {}
      )
      .catch(() => {
        if (activo && onErrorCamara) {
          onErrorCamara("No se pudo acceder a la cámara. Usa el teclado numérico.");
        }
      });

    return () => {
      activo = false;
      // Estado 2 = SCANNING, Estado 3 = PAUSED
      if (html5QrCode.getState() === 2 || html5QrCode.getState() === 3) {
        html5QrCode
          .stop()
          .then(() => html5QrCode.clear())
          .catch(() => {});
      }
    };
  }, [onScan, onErrorCamara]);

  return (
    <div className="overflow-hidden rounded-2xl border-2 border-emerald-500 bg-black">
      <div id={regionId} className="w-full" />
    </div>
  );
}
