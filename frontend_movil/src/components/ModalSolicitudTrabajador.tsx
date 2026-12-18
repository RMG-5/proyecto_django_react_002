import { useEffect, useState } from "react";
import { Camera, X } from "lucide-react";
import api from "../api/axios";

export interface ResguardoItem {
  id: number;
  insumo_id: number;
  insumo_nombre: string;
  categoria: string;
  tipo_control: string;
  item_unico_id: number | null;
  numero_serie: string | null;
  cantidad: number;
  valor_unitario: string | number;
  fecha_entrega: string;
}

interface InsumoCatalogo {
  id: number;
  nombre: string;
  categoria: string;
}

interface Props {
  usuarioId: number;
  resguardos: ResguardoItem[];
  onCerrar: () => void;
  onExito: (mensaje: string) => void;
}

export function ModalSolicitudTrabajador({
  usuarioId,
  resguardos,
  onCerrar,
  onExito,
}: Props) {
  const [tipoTramite, setTipoTramite] = useState<
    "ENTREGA" | "REEMPLAZO_ROTURA" | "DEVOLUCION"
  >("ENTREGA");
  const [catalogo, setCatalogo] = useState<InsumoCatalogo[]>([]);
  const [seleccionId, setSeleccionId] = useState<string>("");
  const [cantidadInput, setCantidadInput] = useState<string>("1");
  const [motivo, setMotivo] = useState("");
  const [fotoEvidencia, setFotoEvidencia] = useState<File | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [errorForm, setErrorForm] = useState("");

  useEffect(() => {
    api
      .get<InsumoCatalogo[]>("/catalogo/insumos")
      .then((res) => {
        const lista = res.data || [];
        setCatalogo(lista);
        if (lista.length > 0) {
          setSeleccionId(String(lista[0].id));
        }
      })
      .catch(() => setErrorForm("No se pudo cargar el catálogo de insumos."));
  }, []);

  const cambiarTipoTramite = (
    nuevoTipo: "ENTREGA" | "REEMPLAZO_ROTURA" | "DEVOLUCION"
  ) => {
    setTipoTramite(nuevoTipo);
    setErrorForm("");
    setCantidadInput("1");
    setFotoEvidencia(null);

    if (nuevoTipo === "ENTREGA") {
      setSeleccionId(catalogo.length > 0 ? String(catalogo[0].id) : "");
    } else {
      setSeleccionId(resguardos.length > 0 ? String(resguardos[0].id) : "");
    }
  };

  const usaResguardoPropio =
    tipoTramite === "DEVOLUCION" || tipoTramite === "REEMPLAZO_ROTURA";

  const resguardoSeleccionado = usaResguardoPropio
    ? resguardos.find((r) => String(r.id) === seleccionId)
    : undefined;

  const esItemConSerie = Boolean(
    resguardoSeleccionado?.tipo_control === "SERIE" ||
      resguardoSeleccionado?.numero_serie
  );

  const maxCantidad = usaResguardoPropio
    ? resguardoSeleccionado?.cantidad || 1
    : 50;

  const handleCantidadChange = (val: string) => {
    const soloDigitos = val.replace(/\D/g, "");
    if (soloDigitos === "") {
      setCantidadInput("");
      return;
    }
    const limitado = Math.min(Number(soloDigitos), maxCantidad);
    setCantidadInput(String(limitado));
  };

  const enviarSolicitud = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!seleccionId) return;

    if (usaResguardoPropio && !resguardoSeleccionado) {
      setErrorForm("No tienes herramientas asignadas para realizar este trámite.");
      return;
    }

    if (tipoTramite === "REEMPLAZO_ROTURA" && !fotoEvidencia) {
      setErrorForm(
        "Para reportar rotura o desgaste debes adjuntar una foto de evidencia."
      );
      return;
    }

    const cantidadFinal = esItemConSerie
      ? 1
      : Math.min(Math.max(1, Number(cantidadInput) || 1), maxCantidad);

    const insumoIdFinal = usaResguardoPropio
      ? resguardoSeleccionado!.insumo_id
      : Number(seleccionId);

    setEnviando(true);
    setErrorForm("");

    try {
      const payload = {
        tipo_movimiento: tipoTramite,
        trabajador_origen_id: usaResguardoPropio ? usuarioId : null,
        trabajador_destino_id: tipoTramite !== "DEVOLUCION" ? usuarioId : null,
        items_solicitados: [
          {
            insumo_id: insumoIdFinal,
            item_unico_id: resguardoSeleccionado?.item_unico_id || null,
            cantidad: cantidadFinal,
          },
        ],
        motivo:
          motivo.trim() ||
          (resguardoSeleccionado?.numero_serie
            ? `Solicitud sobre serie ${resguardoSeleccionado.numero_serie}`
            : `Solicitud desde app móvil (${tipoTramite})`),
        auto_aprobar: false,
      };

      const { data: ordenCreada } = await api.post("/ordenes", payload);

      if (fotoEvidencia && ordenCreada?.id) {
        const formData = new FormData();
        formData.append("foto", fotoEvidencia);
        await api.post(`/ordenes/${ordenCreada.id}/evidencia`, formData, {
          headers: { "Content-Type": "multipart/form-data" },
        });
      }

      onExito("Solicitud enviada correctamente a oficina.");
    } catch (err: any) {
      setErrorForm(
        err.response?.data?.detail || "No se pudo enviar la solicitud."
      );
    } finally {
      setEnviando(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
      <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-3xl bg-white p-6 shadow-xl">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-lg font-bold text-slate-800">
            Nuevo Trámite en Campo
          </h3>
          <button
            type="button"
            onClick={onCerrar}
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
              onChange={(e) => cambiarTipoTramite(e.target.value as any)}
              className="w-full rounded-xl border border-slate-300 bg-slate-50 p-3 text-sm font-medium outline-none focus:border-blue-600"
            >
              <option value="ENTREGA">
                Solicitar Material / Herramienta Nueva
              </option>
              <option value="REEMPLAZO_ROTURA">
                Cambio por Desgaste o Rotura (Mi Equipo)
              </option>
              <option value="DEVOLUCION">
                Devolver Equipo al Almacén (Mi Equipo)
              </option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">
              {usaResguardoPropio
                ? "Selecciona de tu Equipo Asignado"
                : "Herramienta o Insumo"}
            </label>
            <select
              value={seleccionId}
              onChange={(e) => {
                setSeleccionId(e.target.value);
                setCantidadInput("1");
              }}
              className="w-full rounded-xl border border-slate-300 bg-slate-50 p-3 text-sm font-medium outline-none focus:border-blue-600"
            >
              {usaResguardoPropio ? (
                resguardos.length === 0 ? (
                  <option value="">No tienes equipo bajo resguardo</option>
                ) : (
                  resguardos.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.insumo_nombre}{" "}
                      {r.numero_serie
                        ? `(SN: ${r.numero_serie})`
                        : `(Tienes: ${r.cantidad})`}
                    </option>
                  ))
                )
              ) : (
                catalogo.map((ins) => (
                  <option key={ins.id} value={ins.id}>
                    {ins.nombre}
                  </option>
                ))
              )}
            </select>
          </div>

          {!esItemConSerie && (
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                Cantidad {usaResguardoPropio ? `(Máximo: ${maxCantidad})` : ""}
              </label>
              <input
                type="tel"
                value={cantidadInput}
                onChange={(e) => handleCantidadChange(e.target.value)}
                onBlur={() => {
                  if (!cantidadInput || Number(cantidadInput) < 1)
                    setCantidadInput("1");
                }}
                className="w-full rounded-xl border border-slate-300 bg-slate-50 p-3 text-sm font-bold outline-none focus:border-blue-600"
              />
            </div>
          )}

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
                  {fotoEvidencia ? fotoEvidencia.name : "Tomar o Adjuntar Foto"}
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
            disabled={
              enviando || (usaResguardoPropio && resguardos.length === 0)
            }
            className="w-full rounded-xl bg-blue-600 py-3 text-sm font-bold text-white shadow-sm hover:bg-blue-700 disabled:opacity-50"
          >
            {enviando ? "Enviando solicitud..." : "Enviar a Oficina"}
          </button>
        </form>
      </div>
    </div>
  );
}
