import path from "path"
import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { defineConfig } from "vite"

// The e2e servers (WP-057) point the proxy at their own backend; dev uses :8000.
const backend = process.env.BACKEND_URL ?? "http://127.0.0.1:8000"
const proxied = { target: backend, changeOrigin: true, secure: false }

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  envDir: "..", // VITE_* settings (e.g. VITE_THEME, WP-028) come from the root .env; only VITE_* reach the browser
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  server: {
    host: "127.0.0.1",
    proxy: {
      "/api": proxied, // app API (django-ninja)
      "/_allauth": proxied, // allauth headless
      "/accounts": proxied, // OAuth callbacks
    },
  },
})
