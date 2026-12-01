import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// The dev server forwards /api, /health and /uploads (photo files) to the Hono backend,
// so the browser sees a single origin and the backend needs no CORS setup.
const BACKEND_URL = "http://localhost:3000";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      "/api": BACKEND_URL,
      "/health": BACKEND_URL,
      "/uploads": BACKEND_URL,
    },
  },
});
