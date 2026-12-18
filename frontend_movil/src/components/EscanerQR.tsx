import { useEffect, useId, useRef } from "react";
import { Html5Qrcode } from "html5-qrcode";

interface Props {
  onScan: (textoDecodificado: string) => void;
  onErrorCamara?: (mensaje: string) => void;
}

export function EscanerQR({ onScan, onErrorCamara }: Props) {
  const uniqueId = useId().replace(/:/g, "");
  const regionId = `qr-reader-${uniqueId}`;
  const onScanRef = useRef(onScan);
  const onErrorRef = useRef(onErrorCamara);

  onScanRef.current = onScan;
  onErrorRef.current = onErrorCamara;

  useEffect(() => {
    let cancelado = false;
    let scanner: Html5Qrcode | null = null;
    let corriendo = false;

    const detenerSeguro = async () => {
      if (scanner && corriendo) {
        corriendo = false;
        try {
          await scanner.stop();
        } catch {
          // Ignorar errores al liberar cámara ya detenida
        }
      }
      try {
        scanner?.clear();
      } catch {
        // Evitar crash en PC si el nodo DOM ya fue desmontado
      }
    };

    const iniciarCamara = async () => {
      try {
        if (!window.isSecureContext) {
          throw new Error("La cámara requiere HTTPS o localhost.");
        }

        const camaras = await Html5Qrcode.getCameras();
        if (!camaras || camaras.length === 0) {
          throw new Error("No se detectó ninguna cámara en este dispositivo.");
        }

        if (cancelado) return;

        scanner = new Html5Qrcode(regionId, { verbose: false });

        await scanner.start(
          { facingMode: "environment" },
          {
            fps: 10,
            qrbox: (w, h) => {
              const size = Math.max(180, Math.floor(Math.min(w, h) * 0.7));
              return { width: size, height: size };
            },
          },
          (decodedText) => {
            if (cancelado) return;
            cancelado = true;
            detenerSeguro().finally(() => {
              onScanRef.current(decodedText.trim());
            });
          },
          () => {}
        );

        corriendo = true;
      } catch (err: any) {
        if (cancelado) return;
        const msg =
          typeof err === "string"
            ? err
            : err?.message || "No se pudo acceder a la cámara.";
        onErrorRef.current?.(msg);
      }
    };

    const timer = setTimeout(iniciarCamara, 200);

    return () => {
      cancelado = true;
      clearTimeout(timer);
      detenerSeguro();
    };
  }, [regionId]);

  return (
    <div className="w-full overflow-hidden rounded-2xl border-2 border-emerald-500 bg-black">
      <div id={regionId} className="min-h-[220px] w-full" />
    </div>
  );
}
