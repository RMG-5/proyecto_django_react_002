import type { AuthProvider } from "@refinedev/core";
import api from "../api/axios";

export const authProvider: AuthProvider = {
  login: async ({ username, password }) => {
    try {
      const { data } = await api.post("/token/pair", { username, password });
      localStorage.setItem("pc_access_token", data.access);
      localStorage.setItem("pc_refresh_token", data.refresh);

      const { data: user } = await api.get("/me");
      if (user.rol !== "ADMINISTRADOR") {
        localStorage.clear();
        return {
          success: false,
          error: {
            name: "Acceso Denegado",
            message: "Esta interfaz es exclusiva para personal de Oficina.",
          },
        };
      }

      localStorage.setItem("pc_user", JSON.stringify(user));
      return { success: true, redirectTo: "/" };
    } catch (error: any) {
      return {
        success: false,
        error: {
          name: "Error de inicio de sesión",
          message: error.response?.data?.detail || "Credenciales inválidas",
        },
      };
    }
  },
  logout: async () => {
    localStorage.clear();
    return { success: true, redirectTo: "/login" };
  },
  check: async () => {
    const token = localStorage.getItem("pc_access_token");
    return token
      ? { authenticated: true }
      : { authenticated: false, redirectTo: "/login" };
  },
  getIdentity: async () => {
    const user = localStorage.getItem("pc_user");
    return user ? JSON.parse(user) : null;
  },
  onError: async (error) => {
    if (error.status === 401 || error.status === 403) {
      return { logout: true };
    }
    return { error };
  },
};
