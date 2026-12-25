import { useEffect, useState } from "react";
import {
  ArrowDown,
  Plus,
  Trash2,
  UserCheck,
  UserMinus,
  Wrench,
  X,
} from "lucide-react";
import api from "../api/axios";
import type { Orden } from "./ModalValidacionFirma";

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
  max_disponible: number;
}

interface Props {
  onCerrar: () => void;
  onOrdenCreada: (orden: Orden) => void;
}

export function ModalTraspasoDirecto({ onCerrar, onOrdenCreada }: Props) {
  const [trabajadores, setTrabajadores] = useState<Trabajador[]>([]);
  const [origenId, setOrigenId] = useState("");
  const [destinoId, setDestinoId] = useState("");
  const [resguardoOrigen, setResguardoOrigen] = useState<ResguardoTrabajador[]>([]);
  const [cargandoResguardo, setCargandoResguardo] = useState(false);

  const [resguardoActualId, setResguardoActualId] = useState("");
  const [cantidadInput, setCantidadInput] = useState("1");
  const [carrito, setCarrito] = useState<ItemTraspaso[]>([]);
  const [error, setError] = useState("");
  const [procesando, setProcesando] = useState(false);

  useEffect(() => {
    api
      .get<Trabajador[]>("/usuarios?rol=TRABAJADOR")
      .then((res) => setTrabajadores(res.data || []))
      .catch(() => setError("No se pudo cargar la lista de trabajadores."));
  }, []);

  const nombreTrabajador = (t: Trabajador) =>
    t.first_name || t.last_name
      ? `${t.first_name} ${t.last_name}`.trim()
      : t.username;

  const alCambiarOrigen = async (nuevoId: string) => {
    setOrigenId(nuevoId);
    if (destinoId === nuevoId) setDestinoId("");
    setResguardoActualId("");
    setCarrito([]);
    setError("");

    if (!nuevoId) {
      setResguardoOrigen([]);
      return;
    }

    setCargandoResguardo(true);
    try {
      const { data } = await api.get<ResguardoTrabajador[]>(
        `/trabajadores/${nuevoId}/resguardo`
      );
      setResguardoOrigen(data || []);
    } catch {
      setError("Error al consultar el resguardo del trabajador.");
    } finally {
      setCargandoResguardo(false);
    }
  };

  const itemSeleccionado = resguardoOrigen.find(
    (r) => r.id === Number(resguardoActualId)
  );

  const disponiblesParaElegir = resguardoOrigen.filter(
    (r) => !carrito.some((c) => c.resguardo_id === r.id)
  );

  const handleCantidadChange = (valor: string) => {
    const soloDigitos = valor.replace(/\D/g, "");
    if (soloDigitos === "") {
      setCantidadInput("");
      return;
    }
    const max = itemSeleccionado?.cantidad || 1;
    const num = Math.min(Number(soloDigitos), max);
    setCantidadInput(String(num));
  };

  const agregarAlCarrito = () => {
    if (!itemSeleccionado) return;
    const max = itemSeleccionado.cantidad;
    const cantFinal =
      itemSeleccionado.tipo_control === "SERIE"
        ? 1
        : Math.min(Math.max(1, Number(cantidadInput) || 1), max);

    setCarrito((prev) => [
      ...prev,
      {
        resguardo_id: itemSeleccionado.id,
        insumo_id: itemSeleccionado.insumo_id,
        insumo_nombre: itemSeleccionado.insumo_nombre,
        tipo_control: itemSeleccionado.tipo_control,
        item_unico_id: itemSeleccionado.item_unico_id,
        numero_serie: itemSeleccionado.numero_serie,
        cantidad: cantFinal,
        max_disponible: max,
      },
    ]);
    setResguardoActualId("");
    setCantidadInput("1");
    setError("");
  };

  // Función para manejar el envío del formulario de traspaso directo
  const handleSubmit = async (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!origenId || !destinoId || carrito.length === 0) return;

    setProcesando(true);
    setError("");
    try {
      const { data: nuevaOrden } = await api.post<Orden>("/ordenes", {
        tipo_movimiento: "TRASPASO",
        trabajador_origen_id: Number(origenId),
        trabajador_destino_id: Number(destinoId),
        items_solicitados: carrito.map((item) => ({
          insumo_id: item.insumo_id,
          item_unico_id: item.item_unico_id,
          cantidad: item.cantidad,
        })),
        motivo: "Traspaso directo registrado en campo",
        auto_aprobar: true,
      });

      onOrdenCreada(nuevaOrden);
    } catch (err: any) {
      setError(err.response?.data?.detail || "Error al crear el traspaso.");
    } finally {
      setProcesando(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
      <div className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-3xl bg-white p-5 shadow-2xl">
        <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
          <div>
            <h3 className="text-lg font-bold text-slate-800">Traspaso Directo</h3>
            <p className="text-xs text-slate-500">
              Transferencia de equipo entre trabajadores
            </p>
          </div>
          <button
            type="button"
            onClick={onCerrar}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {error && (
          <div className="mb-4 rounded-xl bg-red-50 p-3 text-xs font-semibold text-red-600">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3">
          {/* PASO 1: ORIGEN */}
          <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-3.5">
            <label className="mb-1.5 flex items-center gap-1.5 text-xs font-bold uppercase text-amber-900">
              <UserMinus className="h-4 w-4 text-amber-600" />
              Paso 1: ¿Quién entrega? (Origen)
            </label>
            <select
              required
              value={origenId}
              onChange={(e) => alCambiarOrigen(e.target.value)}
              className="w-full rounded-xl border border-amber-200 bg-white p-2.5 text-sm font-medium text-slate-800 outline-none focus:border-amber-500"
            >
              <option value="">-- Seleccionar trabajador que entrega --</option>
              {trabajadores.map((t) => (
                <option key={t.id} value={t.id}>
                  {nombreTrabajador(t)}
                </option>
              ))}
            </select>
          </div>

          <div className="flex justify-center">
            <ArrowDown className="h-4 w-4 text-slate-400" />
          </div>

          {/* PASO 2: EQUIPO A TRANSFERIR */}
          <div
            className={`rounded-2xl border p-3.5 transition-opacity ${
              origenId
                ? "border-slate-200 bg-slate-50"
                : "pointer-events-none border-slate-100 bg-slate-50/50 opacity-50"
            }`}
          >
            <label className="mb-1.5 flex items-center gap-1.5 text-xs font-bold uppercase text-slate-700">
              <Wrench className="h-4 w-4 text-blue-600" />
              Paso 2: ¿Qué equipo entrega?
            </label>

            <select
              disabled={
                !origenId ||
                cargandoResguardo ||
                disponiblesParaElegir.length === 0
              }
              value={resguardoActualId}
              onChange={(e) => {
                setResguardoActualId(e.target.value);
                setCantidadInput("1");
              }}
              className="w-full rounded-xl border border-slate-300 bg-white p-2.5 text-sm text-slate-800 outline-none focus:border-blue-600"
            >
              <option value="">
                {cargandoResguardo
                  ? "Cargando herramientas..."
                  : resguardoOrigen.length === 0
                    ? "Este trabajador no tiene equipo asignado"
                    : disponiblesParaElegir.length === 0
                      ? "Todo su equipo ya fue agregado"
                      : "-- Seleccionar herramienta o material --"}
              </option>
              {disponiblesParaElegir.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.insumo_nombre}{" "}
                  {r.numero_serie
                    ? `(SN: ${r.numero_serie})`
                    : `(Máx: ${r.cantidad})`}
                </option>
              ))}
            </select>

            {itemSeleccionado && (
              <div className="mt-2.5 flex items-center gap-2">
                {itemSeleccionado.tipo_control === "CANTIDAD" && (
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-semibold text-slate-600">
                      Cant:
                    </span>
                    <input
                      type="tel"
                      value={cantidadInput}
                      onChange={(e) => handleCantidadChange(e.target.value)}
                      onBlur={() => {
                        if (!cantidadInput || Number(cantidadInput) < 1)
                          setCantidadInput("1");
                      }}
                      className="w-16 rounded-xl border border-slate-300 bg-white py-2 text-center text-sm font-bold"
                    />
                    <span className="text-[11px] font-medium text-slate-500">
                      / {itemSeleccionado.cantidad}
                    </span>
                  </div>
                )}
                <button
                  type="button"
                  onClick={agregarAlCarrito}
                  className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-slate-900 py-2.5 text-xs font-bold text-white active:bg-slate-800"
                >
                  <Plus className="h-4 w-4" />
                  Agregar a lista
                </button>
              </div>
            )}

            {carrito.length > 0 && (
              <div className="mt-3 space-y-1.5">
                <p className="text-[11px] font-bold uppercase text-slate-500">
                  Lista a traspasar ({carrito.length}):
                </p>
                <ul className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white px-3 py-1 text-xs">
                  {carrito.map((c) => (
                    <li
                      key={c.resguardo_id}
                      className="flex items-center justify-between py-2"
                    >
                      <span className="font-medium text-slate-800">
                        <strong>
                          {c.numero_serie ? "1x" : `${c.cantidad}x`}
                        </strong>{" "}
                        {c.insumo_nombre}{" "}
                        {c.numero_serie ? `(SN: ${c.numero_serie})` : ""}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setCarrito((prev) =>
                            prev.filter((x) => x.resguardo_id !== c.resguardo_id)
                          )
                        }
                        className="rounded-lg p-1 text-red-500 hover:bg-red-50"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          <div className="flex justify-center">
            <ArrowDown className="h-4 w-4 text-slate-400" />
          </div>

          {/* PASO 3: DESTINO */}
          <div
            className={`rounded-2xl border p-3.5 transition-opacity ${
              carrito.length > 0
                ? "border-emerald-200 bg-emerald-50/50"
                : "pointer-events-none border-slate-100 bg-slate-50/50 opacity-50"
            }`}
          >
            <label className="mb-1.5 flex items-center gap-1.5 text-xs font-bold uppercase text-emerald-900">
              <UserCheck className="h-4 w-4 text-emerald-600" />
              Paso 3: ¿Quién recibe? (Destino)
            </label>
            <select
              required
              value={destinoId}
              onChange={(e) => setDestinoId(e.target.value)}
              className="w-full rounded-xl border border-emerald-200 bg-white p-2.5 text-sm font-medium text-slate-800 outline-none focus:border-emerald-600"
            >
              <option value="">-- Seleccionar trabajador que recibe --</option>
              {trabajadores
                .filter((t) => String(t.id) !== origenId)
                .map((t) => (
                  <option key={t.id} value={t.id}>
                    {nombreTrabajador(t)}
                  </option>
                ))}
            </select>
          </div>

          <button
            type="submit"
            disabled={procesando || carrito.length === 0 || !destinoId}
            className="mt-2 w-full rounded-xl bg-blue-600 py-3.5 text-sm font-bold text-white shadow-sm active:scale-[0.99] disabled:opacity-40"
          >
            {procesando
              ? "Generando orden..."
              : "Continuar a Firmas (ORIGEN → DESTINO)"}
          </button>
        </form>
      </div>
    </div>
  );
}
