import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath } from "node:url";

// En desarrollo la API corre aparte (bun run dev, puerto 3000) y Vite la reenvía.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  server: { proxy: { "/api": `http://localhost:${process.env.API_PORT ?? 3000}` } },
  build: { outDir: "dist" },
});
