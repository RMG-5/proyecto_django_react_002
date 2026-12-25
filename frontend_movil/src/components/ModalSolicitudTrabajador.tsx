import { useEffect, useState } from "react";
import { AlertTriangle, Camera, X } from "lucide-react";
import api from "../api/axios";

// Definición de la estructura de datos para un resguardo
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

// Definición de la estructura de datos para un insumo del catálogo
interface InsumoCatalogo {
  id: number;
  nombre: string;
  categoria: string;
  stock_actual: number;
}

// Props para el componente ModalSolicitudTrabajador
interface Props {
  usuarioId: number;
  resguardos: ResguardoItem[];
  onCerrar: () => void;
  onExito: (mensaje?: string) => void;
}

// Componente ModalSolicitudTrabajador para gestionar solicitudes de herramientas o insumos
export function ModalSolicitudTrabajador({
  usuarioId,
  resguardos = [],
  onCerrar,
  onExito,
}: Props) {
  const [tipoTramite, setTipoTramite] = useState<
    "ENTREGA" | "REEMPLAZO_ROTURA" | "DEVOLUCION"
  >("ENTREGA");
  const [catalogo, setCatalogo] = useState<InsumoCatalogo[]>([]);
  const [cargandoCatalogo, setCargandoCatalogo] = useState(true);
  const [seleccionId, setSeleccionId] = useState<string>("");
  const [cantidadInput, setCantidadInput] = useState<string>("1");
  const [motivo, setMotivo] = useState("");
  const [fotoEvidencia, setFotoEvidencia] = useState<File | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [errorForm, setErrorForm] = useState("");
  const [resultadoExito, setResultadoExito] = useState<{
    titulo: string;
    detalle: string;
    esAdvertencia: boolean;
  } | null>(null);

  // Efecto para cargar el catálogo de insumos al montar el componente
  useEffect(() => {
    let activo = true;
    setCargandoCatalogo(true);

    api
      .get<InsumoCatalogo[]>("/catalogo/insumos")
      .then((res: { data: InsumoCatalogo[] }) => {
        if (!activo) return;
        const lista = Array.isArray(res.data) ? res.data : [];
        setCatalogo(lista);
        setSeleccionId((prev) =>
          prev ? prev : lista.length > 0 ? String(lista[0].id) : "",
        );
      })
      .catch(() => {
        if (activo) setErrorForm("No se pudo cargar el catálogo de insumos.");
      })
      .finally(() => {
        if (activo) setCargandoCatalogo(false);
      });

    return () => {
      activo = false;
    };
  }, []);

  // Función para cambiar el tipo de trámite y resetear campos relacionados
  const cambiarTipoTramite = (
    nuevoTipo: "ENTREGA" | "REEMPLAZO_ROTURA" | "DEVOLUCION",
  ) => {
    setTipoTramite(nuevoTipo);
    setErrorForm("");
    setCantidadInput("1");
    setFotoEvidencia(null);

    if (nuevoTipo === "ENTREGA") {
      const primerCatalogo = catalogo?.[0];
      setSeleccionId(primerCatalogo ? String(primerCatalogo.id) : "");
    } else {
      const primerResguardo = resguardos?.[0];
      setSeleccionId(primerResguardo ? String(primerResguardo.id) : "");
    }
  };

  // Determina si el usuario está usando un resguardo propio basado en el tipo de trámite
  const usaResguardoPropio =
    tipoTramite === "DEVOLUCION" || tipoTramite === "REEMPLAZO_ROTURA";

  // Encuentra el resguardo seleccionado basado en la selección actual
  const resguardoSeleccionado = usaResguardoPropio
    ? resguardos.find((r) => String(r.id) === seleccionId)
    : undefined;

  // Determina si el item seleccionado tiene control por serie o número de serie
  const esItemConSerie = Boolean(
    resguardoSeleccionado?.tipo_control === "SERIE" ||
    resguardoSeleccionado?.numero_serie,
  );

  // Calcula la cantidad máxima permitida basada en si se usa un resguardo propio o no
  const maxCantidad = usaResguardoPropio
    ? Math.max(1, Number(resguardoSeleccionado?.cantidad) || 1)
    : 50;

  // Maneja el cambio en el campo de cantidad, asegurando que solo se ingresen dígitos y se limite al máximo permitido
  const handleCantidadChange = (val: string) => {
    const soloDigitos = val.replace(/\D/g, "");
    if (soloDigitos === "") {
      setCantidadInput("");
      return;
    }
    const limitado = Math.min(Number(soloDigitos), maxCantidad);
    setCantidadInput(String(limitado));
  };

  // Función para enviar la solicitud al backend, manejando validaciones y errores
  const enviarSolicitud = async (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!seleccionId) return;

    if (usaResguardoPropio && !resguardoSeleccionado) {
      setErrorForm(
        "No tienes herramientas asignadas para realizar este trámite.",
      );
      return;
    }

    if (tipoTramite === "REEMPLAZO_ROTURA" && !fotoEvidencia) {
      setErrorForm(
        "Para reportar rotura o desgaste debes adjuntar una foto de evidencia.",
      );
      return;
    }

    const cantidadFinal = esItemConSerie
      ? 1
      : Math.min(Math.max(1, Number(cantidadInput) || 1), maxCantidad);

    const insumoIdFinal = usaResguardoPropio
      ? resguardoSeleccionado!.insumo_id
      : Number(seleccionId);

    // En REEMPLAZO_ROTURA:
    // - item_unico_reemplazado_id lleva el ID de la herramienta dañada del trabajador
    // - item_unico_id va en null para que el almacenista escanee/asigne la nueva en ventanilla
    const itemSolicitado =
      tipoTramite === "REEMPLAZO_ROTURA"
        ? {
            insumo_id: insumoIdFinal,
            item_unico_id: null,
            item_unico_reemplazado_id:
              resguardoSeleccionado?.item_unico_id || null,
            cantidad: cantidadFinal,
          }
        : {
            insumo_id: insumoIdFinal,
            item_unico_id: resguardoSeleccionado?.item_unico_id || null,
            cantidad: cantidadFinal,
          };

    setEnviando(true);
    setErrorForm("");

    // Intentamos enviar la solicitud al backend
    try {
      const payload = {
        tipo_movimiento: tipoTramite,
        trabajador_origen_id: usaResguardoPropio ? usuarioId : null,
        trabajador_destino_id: tipoTramite !== "DEVOLUCION" ? usuarioId : null,
        items_solicitados: [itemSolicitado],
        motivo:
          motivo.trim() ||
          (resguardoSeleccionado?.numero_serie
            ? `Solicitud sobre serie ${resguardoSeleccionado.numero_serie}`
            : `Solicitud desde app móvil (${tipoTramite})`),
        auto_aprobar: false,
      };

      const { data: ordenCreada } = await api.post("/ordenes", payload);

      if (fotoEvidencia && ordenCreada?.id) {
        try {
          const formData = new FormData();
          formData.append(
            "foto",
            fotoEvidencia,
            fotoEvidencia.name || "evidencia.jpg",
          );
          await api.post(`/ordenes/${ordenCreada.id}/evidencia`, formData, {
            headers: { "Content-Type": undefined },
          });
        } catch (fotoErr: any) {
          const msgFoto =
            fotoErr.response?.data?.detail || "no se pudo subir la foto";

          // En lugar de cerrar con onExito, mostramos la pantalla de resumen con advertencia
          setResultadoExito({
            titulo: `Orden #${ordenCreada.id} creada con observaciones`,
            detalle: `Tu solicitud quedó registrada, pero ${msgFoto}. Puedes mostrar este folio en almacén o intentar adjuntarla más tarde.`,
            esAdvertencia: true,
          });
          return;
        }
      }

      onExito("Solicitud enviada correctamente a oficina.");
    } catch (err: any) {
      const detalle = err.response?.data?.detail;
      setErrorForm(
        typeof detalle === "string"
          ? detalle
          : "No se pudo enviar la solicitud.",
      );
    } finally {
      setEnviando(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
      <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-3xl bg-white p-6 shadow-xl">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-lg font-bold text-slate-800">
            Nuevo Trámite en Campo
          </h3>
          <button
            type="button"
            onClick={() => (resultadoExito ? onExito() : onCerrar())}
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

        {resultadoExito ? (
          <div className="space-y-4 text-center py-2">
            <div
              className={`mx-auto flex h-12 w-12 items-center justify-center rounded-full ${
                resultadoExito.esAdvertencia
                  ? "bg-amber-100 text-amber-600"
                  : "bg-emerald-100 text-emerald-600"
              }`}
            >
              <AlertTriangle className="h-6 w-6" />
            </div>

            <h4 className="text-base font-bold text-slate-800">
              {resultadoExito.titulo}
            </h4>

            <p className="rounded-xl bg-slate-50 p-3 text-xs leading-relaxed text-slate-600">
              {resultadoExito.detalle}
            </p>

            <button
              type="button"
              onClick={() => {
                onExito(resultadoExito.titulo);
                onCerrar();
              }}
              className="w-full rounded-xl bg-slate-800 py-3 text-sm font-bold text-white hover:bg-slate-900"
            >
              Entendido
            </button>
          </div>
        ) : (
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
                  Solicitar Nuevo Insumo al Almacén
                </option>
                <option value="REEMPLAZO_ROTURA">
                  Cambio por Desgaste o Rotura (Mi Equipo)
                </option>
                <option value="DEVOLUCION">
                  Devolver Insumo al Almacén (Mi Equipo)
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
                disabled={!usaResguardoPropio && cargandoCatalogo}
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
                ) : cargandoCatalogo ? (
                  <option value="">Cargando catálogo...</option>
                ) : catalogo.length === 0 ? (
                  <option value="">No hay insumos disponibles</option>
                ) : (
                  catalogo.map((ins) => {
                    const disp = ins.stock_actual ?? 0;
                    return (
                      <option key={ins.id} value={ins.id}>
                        {ins.nombre} (En Almacén: {disp})
                      </option>
                    );
                  })
                )}
              </select>
            </div>

            {!esItemConSerie && (
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Cantidad{" "}
                  {usaResguardoPropio ? `(Máximo: ${maxCantidad})` : ""}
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
                placeholder={
                  tipoTramite === "ENTREGA"
                    ? "Ej. Se necesitan conos para señalar cepas..."
                    : tipoTramite === "REEMPLAZO_ROTURA"
                      ? "Ej. Se solicita remplazo de guantes por desgaste..."
                      : "Ej. Se devuelve cortadora porque ya no se utiliza... "
                }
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
              disabled={
                enviando ||
                !seleccionId ||
                (usaResguardoPropio && resguardos.length === 0)
              }
              className="w-full rounded-xl bg-blue-600 py-3 text-sm font-bold text-white shadow-sm hover:bg-blue-700 disabled:opacity-50"
            >
              {enviando ? "Enviando solicitud..." : "Enviar a Oficina"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
