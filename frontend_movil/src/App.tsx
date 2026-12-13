import { useEffect } from "react";
import { LogOut } from "lucide-react";
import api from "./api/axios";
import { useAuthStore } from "./store/authStore";
import type { Usuario } from "./store/authStore";
import { Login } from "./pages/Login";
import { VistaTrabajador } from "./pages/VistaTrabajador";
import { VistaAlmacenista } from "./pages/VistaAlmacenista";

export default function App() {
  const { usuario, accessToken, setUsuario, logout } = useAuthStore();

  useEffect(() => {
    if (!accessToken) return;

    // Actualiza datos del usuario (ej. adeudos o rol) en segundo plano
    api
      .get<Usuario>("/me")
      .then((res) => setUsuario(res.data))
      .catch(() => {
        // Si el token expiró y falló el refresh, el interceptor de axios ejecutará logout()
      });
  }, [accessToken, setUsuario]);

  if (!usuario) {
    return <Login />;
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="sticky top-0 z-10 flex items-center justify-between border-b bg-white px-4 py-3 shadow-xs">
        <div>
          <p className="text-sm font-bold text-slate-800">{usuario.first_name || usuario.username}</p>
          <p className="text-[11px] font-semibold uppercase text-blue-600">{usuario.rol}</p>
        </div>
        <button onClick={logout} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100">
          <LogOut className="h-5 w-5" />
        </button>
      </header>

      <main className="mx-auto max-w-md p-4">
        {usuario.rol === "ALMACENISTA" || usuario.rol === "ADMINISTRADOR" ? (
          <VistaAlmacenista />
        ) : (
          <VistaTrabajador />
        )}
      </main>
    </div>
  );
}
