import { defineConfig } from "vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import { nitro } from "nitro/vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import tsconfigPaths from "vite-tsconfig-paths";

export default defineConfig({
  plugins: [
    tsconfigPaths(),
    tailwindcss(),
    tanstackStart({ server: { entry: "server" } }),
    nitro(),
    react(),
  ],
  resolve: { dedupe: ["react", "react-dom", "@tanstack/react-router", "@tanstack/react-query"] },
  server: {
    proxy: {
      "/api": { target: "https://cafehub-backend.runasp.net", changeOrigin: true, secure: false },
      "^/t/[^/]+/api": { target: "https://cafehub-backend.runasp.net", changeOrigin: true, secure: false },
    },
  },
});
