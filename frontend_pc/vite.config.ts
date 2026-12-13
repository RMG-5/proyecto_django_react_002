import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],

  server: {
    host: true,
    port: 5173,
    strictPort: true,
    watch: {
      usePolling: true,
      ignored: ["**/node_modules/**"],
    },

    proxy: {
      "/api": {
        target: "http://backend:8000",
        changeOrigin: true,
      },
      "/media": { 
        target: "http://backend:8000", 
        changeOrigin: true,
      },
    },
  },
}); 
