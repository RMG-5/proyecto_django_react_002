import { create } from "zustand";
import { persist } from "zustand/middleware";

export interface Usuario {
  id: number;
  username: string;
  first_name: string;
  last_name: string;
  rol: "ADMINISTRADOR" | "ALMACENISTA" | "TRABAJADOR";
  numero_empleado: string | null;
  tiene_adeudos_pendientes: boolean;
}

interface AuthState {
  accessToken: string | null;
  refreshToken: string | null;
  usuario: Usuario | null;
  setTokens: (access: string, refresh: string) => void;
  setUsuario: (usuario: Usuario) => void;
  logout: () => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      accessToken: null,
      refreshToken: null,
      usuario: null,
      setTokens: (access, refresh) =>
        set({ accessToken: access, refreshToken: refresh }),
      setUsuario: (usuario) => set({ usuario }),
      logout: () =>
        set({ accessToken: null, refreshToken: null, usuario: null }),
    }),
    {
      name: "control-herramienta-auth",
    }
  )
);
