import { useEffect, useRef } from "react";
import { Html5Qrcode } from "html5-qrcode";

interface Props {
  onScan: (textoDecodificado: string) => void;
  onErrorCamara?: (mensaje: string) => void;
}

export function EscanerQR({ onScan, onErrorCamara }: Props) {
  const regionId = "qr-reader-container";
  const onScanRef = useRef(onScan);
  const onErrorRef = useRef(onErrorCamara);

  onScanRef.current = onScan;
  onErrorRef.current = onErrorCamara;

  useEffect(() => {
    let cancelado = false;
    const html5QrCode = new Html5Qrcode(regionId);

    const iniciarCamara = async () => {
      try {
        // Verificar contexto seguro (HTTPS o localhost)
        if (!window.isSecureContext) {
          throw new Error("INSECURE_CONTEXT");
        }

        const camaras = await Html5Qrcode.getCameras();
        if (!camaras || camaras.length === 0) {
          throw new Error("NO_CAMERAS");
        }

        // Priorizar cámara trasera (environment / back / rear)
        const camaraTrasera =
          camaras.find((c) => /back|rear|environment|trasera/i.test(c.label)) ||
          camaras[camaras.length - 1];

        if (cancelado) return;

        await html5QrCode.start(
          camaraTrasera.id,
          {
            fps: 10,
            qrbox: { width: 220, height: 220 },
            aspectRatio: 1.0,
          },
          (decodedText) => {
            if (cancelado) return;
            cancelado = true;
            html5QrCode
              .stop()
              .catch(() => {})
              .finally(() => {
                onScanRef.current(decodedText.trim());
              });
          },
          () => {}
        );
      } catch (err: any) {
        if (cancelado) return;
        const msg =
          err?.message === "INSECURE_CONTEXT"
            ? "La cámara requiere HTTPS o localhost. Usa el teclado PIN."
            : "No se pudo iniciar la cámara. Verifica permisos o digita el PIN.";
        onErrorRef.current?.(msg);
      }
    };

    // Pequeño delay para evitar colisión con StrictMode de React
    const timer = setTimeout(iniciarCamara, 150);

    return () => {
      cancelado = true;
      clearTimeout(timer);
      if (html5QrCode.isScanning) {
        html5QrCode.stop().catch(() => {});
      }
    };
  }, []);

  return (
    <div className="overflow-hidden rounded-2xl border-2 border-emerald-500 bg-black">
      <div id={regionId} className="min-h-[260px] w-full" />
    </div>
  );
}
