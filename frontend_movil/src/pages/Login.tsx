import { useState } from "react";
import axios from "axios";
import { Wrench, Lock, User, Eye, EyeOff } from "lucide-react";
import api from "../api/axios";
import { useAuthStore, type Usuario } from "../store/authStore";
import { Toast, type ToastData } from "../components/Toast";

// Tipamos la respuesta exacta de /token/pair (Django Ninja)
interface TokenPairResponse {
  access: string;
  refresh: string;
}

// Tipamos la estructura de error que devuelve la API
interface ApiErrorResponse {
  detail?: string;
}

// Componente de Login
export function Login() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [verPassword, setVerPassword] = useState(false);
  const [cargando, setCargando] = useState(false);
  const [toast, setToast] = useState<ToastData | null>(null);
  const { setTokens, setUsuario } = useAuthStore();

  // Función para manejar el envío del formulario de login
  const handleSubmit = async (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!username.trim() || !password) return;

    setCargando(true);
    setToast(null);

    try {
      // Tipamos la respuesta de /token/pair para mayor seguridad
      const { data: tokenData } = await api.post<TokenPairResponse>(
        "/token/pair",
        {
          username: username.trim(),
          password,
        },
      );

      setTokens(tokenData.access, tokenData.refresh);

      const { data: userData } = await api.get<Usuario>("/me");
      setUsuario(userData);
    } catch (err: unknown) {
      let mensajeError =
        "Usuario o contraseña incorrectos. Verifica tus datos.";

      // Verificamos si el error es un AxiosError y si tiene un detalle específico
      if (axios.isAxiosError<ApiErrorResponse>(err)) {
        const detalle = err.response?.data?.detail;
        if (typeof detalle === "string") {
          mensajeError = detalle;
        }
      }

      setToast({
        tipo: "error",
        mensaje: mensajeError,
      });
    } finally {
      setCargando(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 p-4">
      <Toast toast={toast} onClose={() => setToast(null)} />

      <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-col items-center text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-600 text-white shadow-md">
            <Wrench className="h-7 w-7" />
          </div>
          <h1 className="mt-4 text-xl font-black text-slate-800">
            Control de Herramienta
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            Ingresa tus credenciales para acceder al sistema
          </p>
        </div>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-600">
              Usuario
            </label>
            <div className="relative">
              <User className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                required
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Nombre de usuario"
                className="w-full rounded-xl border border-slate-300 bg-slate-50 py-3 pl-11 pr-4 text-sm font-medium text-slate-800 outline-none focus:border-blue-600 focus:bg-white"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-600">
              Contraseña
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
              <input
                type={verPassword ? "text" : "password"}
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-xl border border-slate-300 bg-slate-50 py-3 pl-11 pr-4 text-sm font-medium text-slate-800 outline-none focus:border-blue-600 focus:bg-white"
              />
              <button
                type="button"
                onClick={() => setVerPassword(!verPassword)}
                className="absolute inset-y-0 right-0 flex items-center px-3 text-slate-400 hover:text-slate-600"
              >
                {verPassword ? (
                  <EyeOff className="h-5 w-5" />
                ) : (
                  <Eye className="h-5 w-5" />
                )}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={cargando}
            className="mt-2 w-full rounded-xl bg-blue-600 py-3.5 font-bold text-white shadow-sm active:scale-[0.99] disabled:opacity-50"
          >
            {cargando ? "Iniciando sesión..." : "Entrar"}
          </button>
        </form>
      </div>
    </div>
  );
}
