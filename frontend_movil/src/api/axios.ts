import axios, { AxiosError, type InternalAxiosRequestConfig } from "axios";
import { useAuthStore } from "../store/authStore";

// Definimos la forma de la respuesta del endpoint /token/refresh
interface RefreshTokenResponse {
  access: string;
  refresh?: string;
}

// Extendemos la configuración de Axios para permitir la bandera personalizada _retry
interface CustomAxiosRequestConfig extends InternalAxiosRequestConfig {
  _retry?: boolean;
}

// Definimos la URL base de la API usando la variable de entorno VITE_API_URL
const API_URL = import.meta.env.VITE_API_URL || "/api";

// Creamos una instancia de Axios con la URL base y cabeceras por defecto
const api = axios.create({
  baseURL: API_URL,
  headers: {
    "Content-Type": "application/json",
  },
});

// Interceptor para agregar el token de acceso a cada solicitud si está disponible
api.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    const token = useAuthStore.getState().accessToken;
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error: AxiosError) => Promise.reject(error)
);

// Interceptor para manejar errores de respuesta, especialmente el caso de token expirado (401)
api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const originalRequest = error.config as CustomAxiosRequestConfig | undefined;

    // Evitar bucles infinitos de reintento
    if (error.response?.status === 401 && originalRequest && !originalRequest._retry) {
      originalRequest._retry = true;
      const { refreshToken, setTokens, logout } = useAuthStore.getState();

      if (refreshToken) {
        try {
          // Tipamos el axios.post con <RefreshTokenResponse>
          const { data } = await axios.post<RefreshTokenResponse>(
            `${API_URL}/token/refresh`,
            { refresh: refreshToken }
          );

          setTokens(data.access, data.refresh || refreshToken);
          originalRequest.headers.Authorization = `Bearer ${data.access}`;
          return api(originalRequest);
        } catch (refreshError) {
          logout();
          return Promise.reject(refreshError);
        }
      } else {
        logout();
      }
    }

    return Promise.reject(error);
  }
);

export default api;
