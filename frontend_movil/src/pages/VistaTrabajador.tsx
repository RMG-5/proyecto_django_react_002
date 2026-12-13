import { useEffect, useState } from "react";
import { AlertTriangle, Wrench, QrCode, PackageCheck, Inbox } from "lucide-react";
import api from "../api/axios";
import { useAuthStore } from "../store/authStore";
import { TokenModal } from "../components/TokenModal";

interface Resguardo {
  id: number;
  insumo_nombre: string;
  categoria: string;
  numero_serie: string | null;
  cantidad: number;
  valor_unitario: string;
  fecha_entrega: string;
}

export function VistaTrabajador() {
  const usuario = useAuthStore((s) => s.usuario);
  const [resguardos, setResguardos] = useState<Resguardo[]>([]);
  const [cargando, setCargando] = useState(true);
  const [ordenIdFirma, setOrdenIdFirma] = useState<number | null>(null);
  const [inputOrden, setInputOrden] = useState("");

  useEffect(() => {
    api
      .get<Resguardo[]>("/mi-resguardo")
      .then((res) => setResguardos(res.data))
      .finally(() => setCargando(false));
  }, []);

  const valorTotal = resguardos.reduce(
    (acc, item) => acc + parseFloat(item.valor_unitario) * item.cantidad,
    0
  );

  return (
    <div className="space-y-5 pb-10">
      {/* BANNER ROJO DE ADEUDO */}
      {usuario?.tiene_adeudos_pendientes && (
        <div className="flex items-start gap-3 rounded-xl border border-red-300 bg-red-600 p-4 text-white shadow-md">
          <AlertTriangle className="h-6 w-6 shrink-0" />
          <div className="text-sm">
            <p className="font-bold">Adeudo Pendiente Registrado</p>
            <p className="opacity-95">
              Cuentas con herramienta extraviada sin saldar. Acude a oficina para regularizar tu estatus.
            </p>
          </div>
        </div>
      )}

      {/* BOTÓN RÁPIDO PARA FIRMAR ENTREGA / DEVOLUCIÓN */}
      <div className="rounded-2xl bg-blue-600 p-4 text-white shadow-md">
        <p className="text-sm font-medium text-blue-100">¿Estás en ventanilla de almacén?</p>
        <div className="mt-2 flex gap-2">
          <input
            type="number"
            placeholder="No. de Orden"
            value={inputOrden}
            onChange={(e) => setInputOrden(e.target.value)}
            className="w-full rounded-xl bg-white/15 px-3 py-2.5 text-white placeholder-blue-200 outline-none focus:ring-2 focus:ring-white"
          />
          <button
            onClick={() => inputOrden && setOrdenIdFirma(Number(inputOrden))}
            className="flex shrink-0 items-center gap-2 rounded-xl bg-white px-4 py-2.5 font-bold text-blue-700 active:scale-95"
          >
            <QrCode className="h-5 w-5" />
            Firmar
          </button>
        </div>
      </div>

      {/* RESUMEN DE VALOR ECONÓMICO */}
      <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div>
          <p className="text-xs font-semibold uppercase text-slate-400">Valor Bajo Resguardo</p>
          <p className="text-2xl font-black text-slate-800">
            ${valorTotal.toLocaleString("es-MX", { minimumFractionDigits: 2 })} MXN
          </p>
        </div>
        <div className="rounded-full bg-emerald-50 p-3 text-emerald-600">
          <PackageCheck className="h-7 w-7" />
        </div>
      </div>

      {/* LISTA DE HERRAMIENTAS */}
      <div>
        <h2 className="mb-3 text-sm font-bold uppercase tracking-wider text-slate-500">
          Mi Equipo Asignado ({resguardos.length})
        </h2>

        {cargando ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-400">
            Cargando equipo asignado...
          </div>
        ) : resguardos.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
            <Inbox className="h-10 w-10 text-slate-300" />
            <p className="mt-2 font-semibold text-slate-700">Sin herramientas asignadas</p>
            <p className="mt-1 text-xs text-slate-400">
              Actualmente no tienes equipo o material bajo tu resguardo.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {resguardos.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
              >
                <div className="flex items-start gap-3">
                  <div className="mt-1 rounded-lg bg-slate-100 p-2 text-slate-600">
                    <Wrench className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="font-bold text-slate-800">{item.insumo_nombre}</p>
                    <p className="text-xs text-slate-500">
                      {item.numero_serie ? `Serie: ${item.numero_serie}` : `Cantidad: ${item.cantidad}`}
                    </p>
                    <p className="mt-1 text-[11px] text-slate-400">
                      Entregado: {new Date(item.fecha_entrega).toLocaleDateString("es-MX")}
                    </p>
                  </div>
                </div>
                <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-700">
                  ${Number(item.valor_unitario).toLocaleString("es-MX")}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {ordenIdFirma && (
        <TokenModal ordenId={ordenIdFirma} onCerrar={() => setOrdenIdFirma(null)} />
      )}
    </div>
  );
}
