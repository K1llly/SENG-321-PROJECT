import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// The SPA calls /api/*; Vite proxies it to the Express API in development and
// strips the prefix, so no API change and no CORS setup are needed.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      "/api": {
        target: "http://localhost:3000",
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api/, "")
      }
    }
  }
});
