import { cloudflare } from "@cloudflare/vite-plugin";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// RECEPTEN_STATE moves local bindings data elsewhere, so e2e runs never touch the dev database.
const statePath = process.env.RECEPTEN_STATE;

export default defineConfig({
  plugins: [react(), cloudflare({ persistState: statePath ? { path: statePath } : true })],
});
