import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  // Relative asset paths are required when the packaged Electron app loads
  // dist/index.html through the file:// protocol.
  base: "./",
  plugins: [react()],
});
