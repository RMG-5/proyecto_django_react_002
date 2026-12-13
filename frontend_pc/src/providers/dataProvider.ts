import type { DataProvider } from "@refinedev/core";
import api from "../api/axios";

export const dataProvider: DataProvider = {
  getList: async ({ resource, filters }) => {
    const params: Record<string, any> = {};
    filters?.forEach((filter) => {
      if ("field" in filter && filter.value !== undefined) {
        params[filter.field] = filter.value;
      }
    });

    const { data } = await api.get(`/${resource}`, { params });
    return {
      data,
      total: Array.isArray(data) ? data.length : 0,
    };
  },
  getOne: async ({ resource, id }) => {
    const { data } = await api.get(`/${resource}/${id}`);
    return { data };
  },
  create: async ({ resource, variables }) => {
    const { data } = await api.post(`/${resource}`, variables);
    return { data };
  },
  update: async ({ resource, id, variables }) => {
    const method = resource.includes("items-unicos") ? "patch" : "put";
    const { data } = await api[method](`/${resource}/${id}`, variables);
    return { data };
  },
  deleteOne: async ({ resource, id }) => {
    const { data } = await api.delete(`/${resource}/${id}`);
    return { data };
  },
  getApiUrl: () => import.meta.env.VITE_API_URL || "/api",
};
