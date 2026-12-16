import { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  ClipboardList,
  KeyRound,
  CheckCheck,
  QrCode,
  Keyboard,
  ArrowLeftRight,
  X,
  RefreshCw,
  Trash2,
  Plus,
} from "lucide-react";
import api from "../api/axios";
import { useAuthStore } from "../store/authStore";
import { EscanerQR } from "../components/EscanerQR";

interface DetalleOrden {
  id: number;
  insumo_id: number;
  insumo_nombre: string;
  tipo_control: string;
  item_unico_id: number | null;
  numero_serie: string | null;
  cantidad: number;
}

interface Orden {
  id: number;
  creado_por_id: number | null;
  tipo_movimiento: string;
  estatus: string;
  trabajador_origen_nombre: string | null;
  trabajador_destino_nombre: string | null;
  motivo: string;
  token_origen_validado: boolean;
  token_destino_validado: boolean;
  detalles: DetalleOrden[];
}

interface ItemDisponible {
  id: number;
  insumo_id: number;
  numero_serie: string;
}

interface Trabajador {
  id: number;
  username: string;
  first_name: string;
  last_name: string;
  numero_empleado: string | null;
}

interface ResguardoTrabajador {
  id: number;
  insumo_id: number;
  insumo_nombre: string;
  tipo_control: "SERIE" | "CANTIDAD";
  item_unico_id: number | null;
  numero_serie: string | null;
  cantidad: number;
}

interface ItemTraspaso {
  resguardo_id: number;
  insumo_id: number;
  insumo_nombre: string;
  tipo_control: "SERIE" | "CANTIDAD";
  item_unico_id: number | null;
  numero_serie: string | null;
  cantidad: number;
}

export function VistaAlmacenista() {
  const { usuario } = useAuthStore();
  const [ordenes, setOrdenes] = useState<Orden[]>([]);
  const [itemsDisponibles, setItemsDisponibles] = useState<ItemDisponible[]>(
    [],
  );
  const [cargando, setCargando] = useState(true);

  // Estados Modal Validación (QR / PIN + Series)
  const [ordenActiva, setOrdenActiva] = useState<Orden | null>(null);
  const [rolFirmante, setRolFirmante] = useState<"ORIGEN" | "DESTINO">(
    "DESTINO",
  );
  const [modoCaptura, setModoCaptura] = useState<"PIN" | "QR">("PIN");
  const [codigo, setCodigo] = useState("");
  const [seriesSeleccionadas, setSeriesSeleccionadas] = useState<
    Record<number, number>
  >({});
  const [mensajeError, setMensajeError] = useState("");
  const [procesando, setProcesando] = useState(false);

  // Estados Modal Traspaso Directo Múltiple
  const [modalTraspaso, setModalTraspaso] = useState(false);
  const [trabajadores, setTrabajadores] = useState<Trabajador[]>([]);
  const [origenId, setOrigenId] = useState<string>("");
  const [destinoId, setDestinoId] = useState<string>("");
  const [resguardoOrigen, setResguardoOrigen] = useState<ResguardoTrabajador[]>(
    [],
  );
  const [resguardoActualId, setResguardoActualId] = useState<string>("");
  const [cantidadActual, setCantidadActual] = useState<number>(1);
  const [carritoTraspaso, setCarritoTraspaso] = useState<ItemTraspaso[]>([]);
  const [errorTraspaso, setErrorTraspaso] = useState("");

  const cargarDatos = useCallback(async () => {
    setCargando(true);
    try {
      const [ordenesRes, itemsRes] = await Promise.all([
        api.get<Orden[]>("/ordenes/pendientes-almacen"),
        api.get<ItemDisponible[]>("/catalogo/items-disponibles"),
      ]);
      setOrdenes(ordenesRes.data);
      setItemsDisponibles(itemsRes.data);
    } catch (error) {
      console.error("Error cargando almacén:", error);
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    cargarDatos();
  }, [cargarDatos]);

  const cancelarOrdenAlmacen = async (ordenId: number) => {
    if (!window.confirm(`¿Seguro que deseas cancelar la Orden #${ordenId}?`))
      return;
    try {
      await api.post(`/ordenes/${ordenId}/cancelar`, {
        motivo_cancelacion: "Cancelada por almacenista en ventanilla",
      });
      await cargarDatos();
    } catch (err: any) {
      alert(err.response?.data?.detail || "No se pudo cancelar la orden.");
    }
  };

  const abrirValidacion = (orden: Orden) => {
    setOrdenActiva(orden);
    setCodigo("");
    setMensajeError("");
    setModoCaptura("PIN");
    setSeriesSeleccionadas({});

    if (
      orden.tipo_movimiento === "DEVOLUCION" ||
      (orden.tipo_movimiento === "TRASPASO" && !orden.token_origen_validado)
    ) {
      setRolFirmante("ORIGEN");
    } else {
      setRolFirmante("DESTINO");
    }
  };

  const enviarValidacion = async (codigoAValidar: string) => {
    if (!ordenActiva || codigoAValidar.length !== 6 || procesando) return;

    if (["ENTREGA", "REEMPLAZO_ROTURA"].includes(ordenActiva.tipo_movimiento)) {
      const faltantes = ordenActiva.detalles.filter(
        (d) =>
          d.tipo_control === "SERIE" &&
          !d.item_unico_id &&
          !seriesSeleccionadas[d.id],
      );
      if (faltantes.length > 0) {
        setMensajeError(
          `Selecciona el número de serie para: ${faltantes[0].insumo_nombre}`,
        );
        return;
      }
    }

    setProcesando(true);
    setMensajeError("");
    try {
      const { data: ordenActualizada } = await api.post<Orden>(
        `/ordenes/${ordenActiva.id}/validar-token`,
        {
          rol_firmante: rolFirmante,
          codigo_ingresado: codigoAValidar,
          series_asignadas: seriesSeleccionadas,
        },
      );

      if (
        ordenActualizada.tipo_movimiento === "TRASPASO" &&
        ordenActualizada.estatus === "APROBADA" &&
        !ordenActualizada.token_destino_validado
      ) {
        setOrdenActiva(ordenActualizada);
        setRolFirmante("DESTINO");
        setCodigo("");
        setModoCaptura("PIN");
        await cargarDatos();
      } else {
        setOrdenActiva(null);
        await cargarDatos();
      }
    } catch (err: any) {
      setMensajeError(
        err.response?.data?.detail || "Código inválido o expirado",
      );
    } finally {
      setProcesando(false);
    }
  };

  const abrirTraspaso = async () => {
    setErrorTraspaso("");
    setOrigenId("");
    setDestinoId("");
    setResguardoOrigen([]);
    setResguardoActualId("");
    setCantidadActual(1);
    setCarritoTraspaso([]);
    setModalTraspaso(true);

    if (trabajadores.length === 0) {
      const { data } = await api.get<Trabajador[]>("/usuarios?rol=TRABAJADOR");
      setTrabajadores(data);
    }
  };

  const alCambiarOrigen = async (nuevoOrigenId: string) => {
    setOrigenId(nuevoOrigenId);
    setResguardoActualId("");
    setCarritoTraspaso([]);
    if (!nuevoOrigenId) {
      setResguardoOrigen([]);
      return;
    }
    const { data } = await api.get<ResguardoTrabajador[]>(
      `/trabajadores/${nuevoOrigenId}/resguardo`,
    );
    setResguardoOrigen(data);
  };

  const agregarAlCarrito = () => {
    const res = resguardoOrigen.find((r) => r.id === Number(resguardoActualId));
    if (!res) return;

    const yaAgregado = carritoTraspaso.find((c) => c.resguardo_id === res.id);
    if (yaAgregado) {
      setErrorTraspaso("Ese ítem ya está en la lista de traspaso.");
      return;
    }

    setErrorTraspaso("");
    setCarritoTraspaso((prev) => [
      ...prev,
      {
        resguardo_id: res.id,
        insumo_id: res.insumo_id,
        insumo_nombre: res.insumo_nombre,
        tipo_control: res.tipo_control,
        item_unico_id: res.item_unico_id,
        numero_serie: res.numero_serie,
        cantidad: res.tipo_control === "SERIE" ? 1 : cantidadActual,
      },
    ]);
    setResguardoActualId("");
    setCantidadActual(1);
  };

  const crearTraspasoDirecto = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!origenId || !destinoId || carritoTraspaso.length === 0) return;

    setProcesando(true);
    setErrorTraspaso("");
    try {
      const { data: nuevaOrden } = await api.post<Orden>("/ordenes", {
        tipo_movimiento: "TRASPASO",
        trabajador_origen_id: Number(origenId),
        trabajador_destino_id: Number(destinoId),
        items_solicitados: carritoTraspaso.map((item) => ({
          insumo_id: item.insumo_id,
          item_unico_id: item.item_unico_id,
          cantidad: item.cantidad,
        })),
        motivo: "Traspaso directo registrado en campo",
        auto_aprobar: true,
      });

      setModalTraspaso(false);
      await cargarDatos();
      abrirValidacion(nuevaOrden);
    } catch (err: any) {
      setErrorTraspaso(
        err.response?.data?.detail || "Error al crear traspaso.",
      );
    } finally {
      setProcesando(false);
    }
  };

  const itemSeleccionadoObj = resguardoOrigen.find(
    (r) => r.id === Number(resguardoActualId),
  );

  return (
    <div className="space-y-4 pb-12">
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-base font-bold text-slate-800">
          <ClipboardList className="h-5 w-5 text-blue-600" />
          Ventanilla ({ordenes.length})
        </h2>

        <div className="flex items-center gap-2">
          <button
            onClick={cargarDatos}
            title="Refrescar órdenes"
            className="rounded-xl border border-slate-200 bg-white p-2.5 text-slate-600 shadow-sm active:bg-slate-100"
          >
            <RefreshCw
              className={`h-4 w-4 ${cargando ? "animate-spin" : ""}`}
            />
          </button>
          <button
            onClick={abrirTraspaso}
            className="flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2.5 text-xs font-bold text-white shadow-sm active:bg-slate-800"
          >
            <ArrowLeftRight className="h-4 w-4" />
            Traspaso Directo
          </button>
        </div>
      </div>

      {cargando ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-400">
          Buscando órdenes pendientes...
        </div>
      ) : ordenes.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
          <CheckCheck className="h-10 w-10 text-emerald-400" />
          <p className="mt-2 font-semibold text-slate-700">
            Todo al día en ventanilla
          </p>
          <p className="mt-1 text-xs text-slate-400">
            No hay órdenes pendientes de validación en este momento.
          </p>
        </div>
      ) : (
        ordenes.map((orden) => {
          const puedeCancelar =
            orden.creado_por_id === usuario?.id ||
            usuario?.rol === "ADMINISTRADOR";

          return (
            <div
              key={orden.id}
              className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
            >
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <span className="rounded-md bg-blue-50 px-2.5 py-1 text-xs font-bold text-blue-700">
                  Orden #{orden.id} • {orden.tipo_movimiento.replace("_", " ")}
                </span>
                <div className="flex items-center gap-2">
                  {orden.tipo_movimiento === "TRASPASO" && (
                    <span className="text-[11px] font-semibold text-amber-600">
                      Firma ({orden.token_origen_validado ? "1/2" : "0/2"})
                    </span>
                  )}
                  {puedeCancelar && (
                    <button
                      onClick={() => cancelarOrdenAlmacen(orden.id)}
                      title="Cancelar orden"
                      className="rounded-lg p-1 text-red-500 hover:bg-red-50"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>

              <div className="mt-2 text-xs text-slate-500">
                {orden.trabajador_origen_nombre && (
                  <p>
                    <strong className="text-slate-700">Entrega:</strong>{" "}
                    {orden.trabajador_origen_nombre}
                  </p>
                )}
                {orden.trabajador_destino_nombre && (
                  <p>
                    <strong className="text-slate-700">Recibe:</strong>{" "}
                    {orden.trabajador_destino_nombre}
                  </p>
                )}
              </div>

              <ul className="my-3 space-y-1.5 text-sm text-slate-700">
                {orden.detalles.map((d) => (
                  <li key={d.id} className="flex justify-between">
                    <span>• {d.insumo_nombre}</span>
                    <span className="font-semibold text-slate-900">
                      {d.numero_serie
                        ? `SN: ${d.numero_serie}`
                        : d.tipo_control === "SERIE"
                          ? "Serie por asignar"
                          : `x${d.cantidad}`}
                    </span>
                  </li>
                ))}
              </ul>

              <button
                onClick={() => abrirValidacion(orden)}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 py-3 font-bold text-white shadow-sm active:bg-emerald-700"
              >
                <CheckCircle2 className="h-5 w-5" />
                Despachar / Validar Firma
              </button>
            </div>
          );
        })
      )}

      {/* MODAL 1: VALIDACIÓN DE FIRMA */}
      {ordenActiva && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 sm:items-center">
          <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white p-6 sm:rounded-2xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-lg font-bold text-slate-800">
                <KeyRound className="h-5 w-5 text-emerald-600" />
                Firma ({rolFirmante}) • Orden #{ordenActiva.id}
              </div>
              <button
                onClick={() => setOrdenActiva(null)}
                className="rounded-lg p-1 text-slate-400"
              >
                <X className="h-6 w-6" />
              </button>
            </div>

            {["ENTREGA", "REEMPLAZO_ROTURA"].includes(
              ordenActiva.tipo_movimiento,
            ) &&
              ordenActiva.detalles.some(
                (d) => d.tipo_control === "SERIE" && !d.item_unico_id,
              ) && (
                <div className="mt-4 space-y-2 rounded-xl border border-amber-200 bg-amber-50 p-3">
                  <p className="text-xs font-bold uppercase text-amber-800">
                    Asigna el Número de Serie Físico:
                  </p>
                  {ordenActiva.detalles
                    .filter(
                      (d) => d.tipo_control === "SERIE" && !d.item_unico_id,
                    )
                    .map((det) => {
                      const opciones = itemsDisponibles.filter(
                        (i) => i.insumo_id === det.insumo_id,
                      );
                      return (
                        <div key={det.id}>
                          <label className="block text-xs font-semibold text-slate-700">
                            {det.insumo_nombre}:
                          </label>
                          <select
                            value={seriesSeleccionadas[det.id] || ""}
                            onChange={(e) =>
                              setSeriesSeleccionadas((prev) => ({
                                ...prev,
                                [det.id]: Number(e.target.value),
                              }))
                            }
                            className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-2 text-sm font-semibold"
                          >
                            <option value="">-- Seleccionar Serie --</option>
                            {opciones.map((op) => (
                              <option key={op.id} value={op.id}>
                                SN: {op.numero_serie}
                              </option>
                            ))}
                          </select>
                        </div>
                      );
                    })}
                </div>
              )}

            <div className="mt-4 grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setModoCaptura("PIN")}
                className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold ${
                  modoCaptura === "PIN"
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-500"
                }`}
              >
                <Keyboard className="h-4 w-4" />
                Digitar PIN
              </button>
              <button
                type="button"
                onClick={() => setModoCaptura("QR")}
                className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold ${
                  modoCaptura === "QR"
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-500"
                }`}
              >
                <QrCode className="h-4 w-4" />
                Escanear QR
              </button>
            </div>

            {modoCaptura === "PIN" ? (
              <>
                <p className="mt-3 text-xs text-slate-500">
                  Digita los 6 dígitos del trabajador (
                  {rolFirmante.toLowerCase()}):
                </p>
                <input
                  type="tel"
                  maxLength={6}
                  value={codigo}
                  onChange={(e) => setCodigo(e.target.value.replace(/\D/g, ""))}
                  placeholder="000000"
                  className="mt-2 w-full rounded-2xl border-2 border-slate-300 py-3.5 text-center text-3xl font-black tracking-[0.4em] outline-none focus:border-emerald-600"
                />
              </>
            ) : (
              <div className="mt-3">
                <EscanerQR
                  onScan={(texto) => {
                    setCodigo(texto);
                    enviarValidacion(texto);
                  }}
                  onErrorCamara={(msg) => {
                    setMensajeError(msg);
                    setModoCaptura("PIN");
                  }}
                />
              </div>
            )}

            {mensajeError && (
              <p className="mt-2 text-center text-xs font-bold text-red-600">
                {mensajeError}
              </p>
            )}

            <div className="mt-5 flex gap-3">
              <button
                type="button"
                onClick={() => setOrdenActiva(null)}
                className="w-1/3 rounded-xl bg-slate-100 py-3.5 font-semibold text-slate-600"
              >
                Cancelar
              </button>

              <button
                type="button"
                onClick={() => enviarValidacion(codigo)}
                disabled={codigo.length !== 6 || procesando}
                className="w-2/3 rounded-xl bg-emerald-600 py-3.5 font-bold text-white disabled:opacity-40"
              >
                {procesando ? "Validando..." : "Confirmar"}
              </button>
            </div>
          </div>
        </div>
      )}

      {modalTraspaso && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
          <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-3xl bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-800">
                Traspaso Directo en Campo
              </h3>
              <button
                type="button"
                onClick={() => setModalTraspaso(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {errorTraspaso && (
              <div className="mb-4 rounded-xl bg-red-50 p-3 text-xs font-medium text-red-600">
                {errorTraspaso}
              </div>
            )}

            <form onSubmit={crearTraspasoDirecto} className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  1. Quién Entrega (Origen)
                </label>
                <select
                  required
                  value={origenId}
                  onChange={(e) => alCambiarOrigen(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 p-3 text-sm"
                >
                  <option value="">-- Seleccionar Trabajador --</option>
                  {trabajadores.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.first_name || t.last_name
                        ? `${t.first_name} ${t.last_name}`.trim()
                        : t.username}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50 p-3">
                <label className="block text-xs font-bold text-slate-700">
                  2. Agregar Herramientas del Resguardo
                </label>
                <select
                  disabled={!origenId || resguardoOrigen.length === 0}
                  value={resguardoActualId}
                  onChange={(e) => {
                    setResguardoActualId(e.target.value);
                    setCantidadActual(1);
                  }}
                  className="w-full rounded-xl border border-slate-300 bg-white p-2.5 text-sm disabled:opacity-50"
                >
                  <option value="">
                    {origenId && resguardoOrigen.length === 0
                      ? "Sin herramientas en resguardo"
                      : "-- Elegir herramienta o material --"}
                  </option>
                  {resguardoOrigen.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.insumo_nombre}{" "}
                      {r.numero_serie
                        ? `(SN: ${r.numero_serie})`
                        : `(Disp: ${r.cantidad})`}
                    </option>
                  ))}
                </select>

                {itemSeleccionadoObj && (
                  <div className="flex items-center gap-2 pt-1">
                    {itemSeleccionadoObj.tipo_control === "CANTIDAD" && (
                      <input
                        type="number"
                        min={1}
                        max={itemSeleccionadoObj.cantidad}
                        value={cantidadActual}
                        onChange={(e) =>
                          setCantidadActual(Number(e.target.value))
                        }
                        className="w-24 rounded-xl border border-slate-300 bg-white p-2 text-center text-sm font-bold"
                      />
                    )}
                    <button
                      type="button"
                      onClick={agregarAlCarrito}
                      className="flex flex-1 items-center justify-center gap-1 rounded-xl bg-slate-800 py-2 text-xs font-bold text-white"
                    >
                      <Plus className="h-4 w-4" />
                      Agregar a la lista
                    </button>
                  </div>
                )}

                {carritoTraspaso.length > 0 && (
                  <ul className="mt-2 divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white px-3 py-1 text-xs">
                    {carritoTraspaso.map((c) => (
                      <li
                        key={c.resguardo_id}
                        className="flex items-center justify-between py-2"
                      >
                        <span>
                          <strong>
                            {c.numero_serie ? "1x" : `${c.cantidad}x`}
                          </strong>{" "}
                          {c.insumo_nombre}{" "}
                          {c.numero_serie ? `(SN: ${c.numero_serie})` : ""}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setCarritoTraspaso((prev) =>
                              prev.filter(
                                (x) => x.resguardo_id !== c.resguardo_id,
                              ),
                            )
                          }
                          className="text-red-500"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  3. Quién Recibe (Destino)
                </label>
                <select
                  required
                  value={destinoId}
                  onChange={(e) => setDestinoId(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 p-3 text-sm"
                >
                  <option value="">-- Seleccionar Trabajador --</option>
                  {trabajadores
                    .filter((t) => String(t.id) !== origenId)
                    .map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.first_name || t.last_name
                          ? `${t.first_name} ${t.last_name}`.trim()
                          : t.username}
                      </option>
                    ))}
                </select>
              </div>

              <button
                type="submit"
                disabled={
                  procesando || carritoTraspaso.length === 0 || !destinoId
                }
                className="mt-2 w-full rounded-xl bg-blue-600 py-3.5 font-bold text-white disabled:opacity-40"
              >
                {procesando ? "Generando..." : "Iniciar Doble Firma"}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
