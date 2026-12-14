import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const apiTarget = process.env.VITE_API_PROXY_TARGET || "http://localhost:8000";
const isGitHubPages = process.env.GITHUB_ACTIONS === "true";

export default defineConfig({
  plugins: [react()],
  base: isGitHubPages ? "/CodeAlpha_credit-model/" : "/",
  server: { port: 5173, proxy: { "/api": { target: apiTarget, changeOrigin: true } } },
});
