import type { DataProvider, HttpError } from "@refinedev/core";
import type { AxiosError } from "axios";
import api from "../api/axios";

/**
 * Convierte errores de Axios + Django Ninja ({ detail: "..." })
 * al formato HttpError que Refine muestra en las notificaciones de Ant Design.
 */
const handleAxiosError = (error: unknown): never => {
  const axiosError = error as AxiosError<{ detail?: string | Array<{ msg: string }> }>;
  const statusCode = axiosError.response?.status ?? 500;
  const rawDetail = axiosError.response?.data?.detail;

  let message = "Ocurrió un error inesperado al comunicarse con el servidor.";

  if (typeof rawDetail === "string") {
    message = rawDetail;
  } else if (Array.isArray(rawDetail) && rawDetail.length > 0) {
    // Errores de validación de Pydantic (422)
    message = rawDetail.map((err) => err.msg).join(", ");
  } else if (axiosError.message) {
    message = axiosError.message;
  }

  const httpError: HttpError = {
    message,
    statusCode,
  };

  throw httpError;
};

export const dataProvider: DataProvider = {
  getList: async ({ resource, filters }) => {
    try {
      const params: Record<string, unknown> = {};
      filters?.forEach((filter) => {
        if ("field" in filter && filter.value !== undefined && filter.value !== "") {
          params[filter.field] = filter.value;
        }
      });

      const { data } = await api.get(`/${resource}`, { params });
      return {
        data,
        total: Array.isArray(data) ? data.length : 0,
      };
    } catch (error) {
      return handleAxiosError(error);
    }
  },

  getOne: async ({ resource, id }) => {
    try {
      const { data } = await api.get(`/${resource}/${id}`);
      return { data };
    } catch (error) {
      return handleAxiosError(error);
    }
  },

  create: async ({ resource, variables }) => {
    try {
      const { data } = await api.post(`/${resource}`, variables);
      return { data };
    } catch (error) {
      return handleAxiosError(error);
    }
  },

  update: async ({ resource, id, variables, meta }) => {
    try {
      // Permite forzar el método desde meta.method si algún endpoint lo requiere
      const method =
        meta?.method ?? (resource.includes("items-unicos") ? "patch" : "put");
      const { data } = await api[method](`/${resource}/${id}`, variables);
      return { data };
    } catch (error) {
      return handleAxiosError(error);
    }
  },

  deleteOne: async ({ resource, id }) => {
    try {
      const { data } = await api.delete(`/${resource}/${id}`);
      return { data };
    } catch (error) {
      return handleAxiosError(error);
    }
  },

  // Útil para acciones personalizadas: /baja, /reactivar, /aprobar, /rechazar, /saldar
  custom: async ({ url, method, payload, query, headers }) => {
    try {
      const { data } = await api.request({
        url,
        method,
        data: payload,
        params: query,
        headers,
      });
      return { data };
    } catch (error) {
      return handleAxiosError(error);
    }
  },

  getApiUrl: () => import.meta.env.VITE_API_URL || "/api",
};