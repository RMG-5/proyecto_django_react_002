import { useEffect, useId, useRef } from "react";
import { Html5Qrcode } from "html5-qrcode";

// Definición de las propiedades del componente EscanerQR
interface Props {
  onScan: (textoDecodificado: string) => void;
  onErrorCamara?: (mensaje: string) => void;
}

// Componente para escanear códigos QR usando la cámara del dispositivo
export function EscanerQR({ onScan, onErrorCamara }: Props) {
  const uniqueId = useId().replace(/:/g, "");
  const regionId = `qr-reader-${uniqueId}`;
  const onScanRef = useRef(onScan);
  const onErrorRef = useRef(onErrorCamara);

  onScanRef.current = onScan;
  onErrorRef.current = onErrorCamara;

  // Efecto para iniciar y detener el escaneo de QR al montar y desmontar el componente
  useEffect(() => {
    let cancelado = false;
    let scanner: Html5Qrcode | null = null;
    let corriendo = false;

    // Función para detener el escaneo de manera segura 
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

    // Función para detener el escáner de manera segura, evitando errores si la cámara ya está detenida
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
            qrbox: (w: number, h: number) => {
              const size = Math.max(180, Math.floor(Math.min(w, h) * 0.7));
              return { width: size, height: size };
            },
          },
          (decodedText: string) => {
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
