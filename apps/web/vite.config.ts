/// <reference types="vitest/config" />
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  // Listen on all addresses. The default is `localhost` only, which on some systems is IPv6 only:
  // then 127.0.0.1, a forwarded port and another machine get no answer.
  server: { host: true },
  preview: { host: true },
  worker: { format: "es" },
  test: { name: "web" },
});
