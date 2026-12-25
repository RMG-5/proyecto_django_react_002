import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";

// Extraemos los roles en un tipo reutilizable
export type RolUsuario = "ADMINISTRADOR" | "ALMACENISTA" | "TRABAJADOR";

// Interfaz para el usuario
export interface Usuario {
  id: number;
  username: string;
  first_name: string;
  last_name: string;
  rol: RolUsuario;
  numero_empleado: string | null;
  tiene_adeudos_pendientes: boolean;
}

// Exportamos AuthState por si en necesario usarlo en tests, selectores o slices
export interface AuthState {
  accessToken: string | null;
  refreshToken: string | null;
  usuario: Usuario | null;
  setTokens: (access: string, refresh: string) => void;
  setUsuario: (usuario: Usuario | null) => void; // Permite limpiar solo el usuario si hace falta
  logout: () => void;
}

// Store con persistencia y almacenamiento tipado
export const useAuthStore = create<AuthState>()(
  persist<AuthState>(
    (set: (state: Partial<AuthState>) => void) => ({
      accessToken: null,
      refreshToken: null,
      usuario: null,

      setTokens: (access: string, refresh: string) =>
        set({ accessToken: access, refreshToken: refresh }),

      setUsuario: (usuario: Usuario | null) => set({ usuario }),

      logout: () =>
        set({ accessToken: null, refreshToken: null, usuario: null }),
    }),
    {
      name: "control-herramienta-auth",
      storage: createJSONStorage(() => localStorage), // Tipado explícito del storage
    }
  )
);
