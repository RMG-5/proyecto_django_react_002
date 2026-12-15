import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  QrCode,
  PackageCheck,
  Inbox,
  PlusCircle,
  Clock,
  CheckCircle2,
  XCircle,
  Camera,
  X,
  RefreshCw,
} from "lucide-react";
import api from "../api/axios";
import { useAuthStore } from "../store/authStore";
import type { Usuario } from "../store/authStore";
import { TokenModal } from "../components/TokenModal";

interface Resguardo {
  id: number;
  insumo_nombre: string;
  categoria: string;
  numero_serie: string | null;
  cantidad: number;
  valor_unitario: string | number;
  fecha_entrega: string;
}

interface DetalleOrden {
  id: number;
  insumo_nombre: string;
  numero_serie: string | null;
  cantidad: number;
}

interface OrdenMovil {
  id: number;
  tipo_movimiento: string;
  estatus: "PENDIENTE" | "APROBADA" | "COMPLETADA" | "RECHAZADA" | "CANCELADA";
  motivo: string;
  fecha_creacion: string;
  detalles: DetalleOrden[];
}

interface InsumoCatalogo {
  id: number;
  nombre: string;
  categoria: string;
}

export function VistaTrabajador() {
  const { usuario, accessToken, setUsuario } = useAuthStore();

  const [resguardos, setResguardos] = useState<Resguardo[]>([]);
  const [ordenes, setOrdenes] = useState<OrdenMovil[]>([]);
  const [catalogo, setCatalogo] = useState<InsumoCatalogo[]>([]);
  const [cargando, setCargando] = useState(true);

  // Modal de Firma QR / PIN
  const [ordenIdFirma, setOrdenIdFirma] = useState<number | null>(null);

  // Modal de Nueva Solicitud / Reporte
  const [modalSolicitud, setModalSolicitud] = useState(false);
  const [tipoTramite, setTipoTramite] = useState<
    "ENTREGA" | "REEMPLAZO_ROTURA" | "DEVOLUCION"
  >("ENTREGA");
  const [insumoSeleccionado, setInsumoSeleccionado] = useState<string>("");
  const [cantidad, setCantidad] = useState<number>(1);
  const [motivo, setMotivo] = useState("");
  const [fotoEvidencia, setFotoEvidencia] = useState<File | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [errorForm, setErrorForm] = useState("");

  // Carga sincronizada de perfil, resguardos y órdenes
  const cargarDatos = useCallback(async () => {
    if (!accessToken) return;
    setCargando(true);
    try {
      const [perfilRes, resguardosRes, ordenesRes] = await Promise.all([
        api.get<Usuario>("/me"),
        api.get<Resguardo[]>("/mi-resguardo"),
        api.get<OrdenMovil[]>("/mis-ordenes?solo_activas=false"),
      ]);
      setUsuario(perfilRes.data);
      setResguardos(resguardosRes.data);
      setOrdenes(ordenesRes.data);
    } catch (error) {
      console.error("Error al sincronizar datos del trabajador:", error);
    } finally {
      setCargando(false);
    }
  }, [accessToken, setUsuario]);

  useEffect(() => {
    cargarDatos();
  }, [cargarDatos]);

  // Cargar catálogo solo cuando abre el modal de solicitud
  const abrirModalSolicitud = async () => {
    setErrorForm("");
    setMotivo("");
    setFotoEvidencia(null);
    setCantidad(1);
    setModalSolicitud(true);
    if (catalogo.length === 0) {
      try {
        const { data } = await api.get<InsumoCatalogo[]>("/catalogo/insumos");
        setCatalogo(data);
        if (data.length > 0) setInsumoSeleccionado(String(data[0].id));
      } catch {
        setErrorForm("No se pudo cargar el catálogo de insumos.");
      }
    }
  };

  const enviarSolicitud = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!usuario || !insumoSeleccionado) return;

    if (tipoTramite === "REEMPLAZO_ROTURA" && !fotoEvidencia) {
      setErrorForm(
        "Para reportar rotura o desgaste debes adjuntar una foto de evidencia.",
      );
      return;
    }

    setEnviando(true);
    setErrorForm("");

    try {
      const payload = {
        tipo_movimiento: tipoTramite,
        trabajador_origen_id: tipoTramite === "DEVOLUCION" ? usuario.id : null,
        trabajador_destino_id: tipoTramite !== "DEVOLUCION" ? usuario.id : null,
        items_solicitados: [
          {
            insumo_id: Number(insumoSeleccionado),
            cantidad: Number(cantidad),
          },
        ],
        motivo: motivo.trim() || `Solicitud desde app móvil (${tipoTramite})`,
        auto_aprobar: false,
      };

      const { data: ordenCreada } = await api.post("/ordenes", payload);

      // Si adjuntó foto de evidencia, la subimos enseguida
      if (fotoEvidencia && ordenCreada?.id) {
        const formData = new FormData();
        formData.append("foto", fotoEvidencia);
        await api.post(`/ordenes/${ordenCreada.id}/evidencia`, formData, {
          headers: { "Content-Type": "multipart/form-data" },
        });
      }

      setModalSolicitud(false);
      await cargarDatos();
    } catch (err: any) {
      setErrorForm(
        err.response?.data?.detail || "No se pudo enviar la solicitud.",
      );
    } finally {
      setEnviando(false);
    }
  };

  const cancelarSolicitud = async (ordenId: number) => {
    if (!window.confirm(`¿Deseas cancelar tu solicitud #${ordenId}?`)) return;
    try {
      await api.post(`/ordenes/${ordenId}/cancelar`, {
        motivo_cancelacion: "Cancelada por el trabajador",
      });
      await cargarDatos();
    } catch (err: any) {
      alert(err.response?.data?.detail || "No se pudo cancelar la solicitud.");
    }
  };

  // Cálculo blindado contra nulos o strings mal formateados
  const valorTotal = resguardos.reduce((acc, item) => {
    const precio = Number(item.valor_unitario) || 0;
    const cant = Number(item.cantidad) || 0;
    return acc + precio * cant;
  }, 0);

  const ordenesListasParaFirmar = ordenes.filter(
    (o) => o.estatus === "APROBADA",
  );
  const solicitudesRecientes = ordenes
    .filter((o) => o.estatus !== "APROBADA")
    .slice(0, 5);

  return (
    <div className="space-y-5 pb-12">
      {/* BANNER ROJO DE ADEUDO */}
      {usuario?.tiene_adeudos_pendientes && (
        <div className="flex items-start gap-3 rounded-xl border border-red-300 bg-red-600 p-4 text-white shadow-md">
          <AlertTriangle className="h-6 w-6 shrink-0" />
          <div className="text-sm">
            <p className="font-bold">Adeudo Pendiente Registrado</p>
            <p className="opacity-95">
              Cuentas con herramienta extraviada sin saldar. Acude a oficina
              para regularizar tu estatus.
            </p>
          </div>
        </div>
      )}

      {/* ÓRDENES LISTAS PARA FIRMAR EN VENTANILLA */}
      {ordenesListasParaFirmar.length > 0 && (
        <div className="space-y-2.5">
          <h2 className="text-xs font-bold uppercase tracking-wider text-blue-700">
            Listo en Almacén para Recoger / Firmar (
            {ordenesListasParaFirmar.length})
          </h2>
          {ordenesListasParaFirmar.map((orden) => (
            <div
              key={orden.id}
              className="rounded-2xl bg-blue-600 p-4 text-white shadow-md"
            >
              <div className="flex items-center justify-between">
                <span className="rounded-md bg-white/20 px-2 py-0.5 text-xs font-bold">
                  Orden #{orden.id} • {orden.tipo_movimiento.replace("_", " ")}
                </span>
                <span className="text-xs text-blue-100">
                  {new Date(orden.fecha_creacion).toLocaleDateString("es-MX")}
                </span>
              </div>

              <p className="mt-2 text-sm font-medium text-blue-50">
                {orden.detalles
                  .map((d) => `${d.cantidad}x ${d.insumo_nombre}`)
                  .join(", ")}
              </p>

              <button
                onClick={() => setOrdenIdFirma(orden.id)}
                className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-white py-3 font-bold text-blue-700 shadow-sm active:scale-[0.99]"
              >
                <QrCode className="h-5 w-5" />
                Mostrar Código / QR para Firmar
              </button>
            </div>
          ))}
        </div>
      )}

      {/* RESUMEN DE VALOR ECONÓMICO + ACCIÓN RÁPIDA */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold uppercase text-slate-400">
              Valor Bajo Resguardo
            </p>
            <p className="text-2xl font-black text-slate-800">
              {cargando
                ? "Calculando..."
                : `$${valorTotal.toLocaleString("es-MX", {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })} MXN`}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={cargarDatos}
              title="Actualizar datos"
              className="rounded-full bg-slate-100 p-2.5 text-slate-600 active:bg-slate-200"
            >
              <RefreshCw
                className={`h-5 w-5 ${cargando ? "animate-spin" : ""}`}
              />
            </button>
            <div className="rounded-full bg-emerald-50 p-3 text-emerald-600">
              <PackageCheck className="h-7 w-7" />
            </div>
          </div>
        </div>

        <button
          onClick={abrirModalSolicitud}
          className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 py-3 text-sm font-bold text-white active:bg-slate-800"
        >
          <PlusCircle className="h-4 w-4" />
          Solicitar Material o Reportar Falla
        </button>
      </div>

      {/* LISTA DE HERRAMIENTAS BAJO RESGUARDO */}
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
            <p className="mt-2 font-semibold text-slate-700">
              Sin herramientas asignadas
            </p>
            <p className="mt-1 text-xs text-slate-400">
              Actualmente no tienes equipo o material bajo tu resguardo.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {resguardos.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
              >
                <div>
                  <p className="font-bold text-slate-800">
                    {item.insumo_nombre}
                  </p>
                  <p className="text-xs text-slate-500">
                    {item.numero_serie
                      ? `Serie: ${item.numero_serie}`
                      : `Cantidad: ${item.cantidad}`}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-400">
                    Entregado:{" "}
                    {new Date(item.fecha_entrega).toLocaleDateString("es-MX")}
                  </p>
                </div>
                <div className="text-right">
                  <span className="text-sm font-bold text-slate-700">
                    $
                    {(Number(item.valor_unitario) || 0).toLocaleString("es-MX")}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* SEMÁFORO DE SOLICITUDES RECIENTES */}
      {solicitudesRecientes.length > 0 && (
        <div className="mt-6">
          <h2 className="mb-3 text-sm font-bold uppercase tracking-wider text-slate-500">
            Mis Solicitudes y Trámites
          </h2>
          <div className="space-y-3">
            {solicitudesRecientes.map((sol) => {
              const badge =
                sol.estatus === "PENDIENTE"
                  ? {
                      color: "bg-amber-100 text-amber-800",
                      icon: <Clock className="h-3.5 w-3.5" />,
                      texto: "Pendiente Oficina",
                    }
                  : sol.estatus === "COMPLETADA"
                    ? {
                        color: "bg-emerald-100 text-emerald-800",
                        icon: <CheckCircle2 className="h-3.5 w-3.5" />,
                        texto: "Entregada",
                      }
                    : {
                        color: "bg-red-100 text-red-800",
                        icon: <XCircle className="h-3.5 w-3.5" />,
                        texto: "Rechazada",
                      };

              return (
                <div
                  key={sol.id}
                  className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-500">
                      #{sol.id} • {sol.tipo_movimiento.replace("_", " ")}
                    </span>
                    <div className="flex items-center gap-2">
                      <span
                        className={`flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${badge.color}`}
                      >
                        {badge.icon}
                        {badge.texto}
                      </span>
                      {sol.estatus === "PENDIENTE" && (
                        <button
                          onClick={() => cancelarSolicitud(sol.id)}
                          className="rounded-md bg-red-50 px-2 py-0.5 text-[11px] font-bold text-red-600 hover:bg-red-100"
                        >
                          Cancelar
                        </button>
                      )}
                    </div>
                  </div>

                  <p className="mt-2 text-sm font-semibold text-slate-800">
                    {sol.detalles
                      .map((d) => `${d.cantidad}x ${d.insumo_nombre}`)
                      .join(", ")}
                  </p>

                  {sol.motivo && (
                    <p className="mt-1 text-xs italic text-slate-500">
                      "{sol.motivo}"
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* MODAL FIRMA QR / PIN */}
      {ordenIdFirma && (
        <TokenModal
          ordenId={ordenIdFirma}
          onCerrar={() => {
            setOrdenIdFirma(null);
            cargarDatos(); // Refresca automáticamente tras cerrar el modal de firma
          }}
        />
      )}

      {/* MODAL BUZÓN DE SOLICITUDES / INCIDENCIAS */}
      {modalSolicitud && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-800">
                Nuevo Trámite en Campo
              </h3>
              <button
                type="button"
                onClick={() => setModalSolicitud(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {errorForm && (
              <div className="mb-4 rounded-xl bg-red-50 p-3 text-xs font-medium text-red-600">
                {errorForm}
              </div>
            )}

            <form onSubmit={enviarSolicitud} className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Tipo de Trámite
                </label>
                <select
                  value={tipoTramite}
                  onChange={(e) => setTipoTramite(e.target.value as any)}
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 p-3 text-sm font-medium outline-none focus:border-blue-600"
                >
                  <option value="ENTREGA">
                    Solicitar Material / Herramienta Nueva
                  </option>
                  <option value="REEMPLAZO_ROTURA">
                    Cambio por Desgaste o Rotura
                  </option>
                  <option value="DEVOLUCION">Devolver Equipo al Almacén</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Herramienta o Insumo
                </label>
                <select
                  value={insumoSeleccionado}
                  onChange={(e) => setInsumoSeleccionado(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 p-3 text-sm font-medium outline-none focus:border-blue-600"
                >
                  {catalogo.map((ins) => (
                    <option key={ins.id} value={ins.id}>
                      {ins.nombre}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Cantidad
                </label>
                <input
                  type="number"
                  min={1}
                  max={50}
                  value={cantidad}
                  onChange={(e) => setCantidad(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 p-3 text-sm font-medium outline-none focus:border-blue-600"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Motivo / Detalle
                </label>
                <textarea
                  rows={2}
                  required
                  value={motivo}
                  onChange={(e) => setMotivo(e.target.value)}
                  placeholder="Ej. Guantes rotos por uso en soldadura..."
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 p-3 text-sm outline-none focus:border-blue-600"
                />
              </div>

              {tipoTramite === "REEMPLAZO_ROTURA" && (
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Foto de Evidencia (Obligatoria)
                  </label>
                  <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-3 text-xs font-semibold text-slate-600 hover:bg-slate-100">
                    <Camera className="h-4 w-4" />
                    <span>
                      {fotoEvidencia
                        ? fotoEvidencia.name
                        : "Tomar o Adjuntar Foto"}
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      capture="environment"
                      className="hidden"
                      onChange={(e) =>
                        setFotoEvidencia(e.target.files?.[0] || null)
                      }
                    />
                  </label>
                </div>
              )}

              <button
                type="submit"
                disabled={enviando}
                className="w-full rounded-xl bg-blue-600 py-3 text-sm font-bold text-white shadow-sm hover:bg-blue-700 disabled:opacity-50"
              >
                {enviando ? "Enviando solicitud..." : "Enviar a Oficina"}
              </button>
            </form>
          </div>
        </div>
      )}
      <div />
    </div>
  );
}
