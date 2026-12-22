import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react()],
  // strictPort: the backend only accepts this origin. fs.allow: styles live in /design at the repo root.
  server: { port: 5173, strictPort: true, fs: { allow: [".."] } },
});
