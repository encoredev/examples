/// <reference types="vitest/config" />
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import path from "node:path";
import { defineConfig } from "vite";

// `encore run` starts this dev server when http://web.localhost:4000 is
// first opened, and gives it the port to listen on in PORT.
const port = Number(process.env.PORT) || undefined;

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { "@": path.resolve(import.meta.dirname, "./src") },
  },
  // Dev and test sessions can serve this directory at once: give each its own cache.
  cacheDir: port ? `node_modules/.vite-encore/${port}` : undefined,
  server: { port, strictPort: port !== undefined },
  test: {
    environment: "jsdom",
    setupFiles: ["./src/test-setup.ts"],
  },
});
