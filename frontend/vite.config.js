import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

function attachProxyErrorHandler(proxy) {
  proxy.on("error", (_err, _req, res) => {
    if (res && !res.headersSent) {
      res.writeHead(503, { "Content-Type": "application/json" });
      res.end(
        JSON.stringify({
          detail:
            "Backend scanning server is offline on http://127.0.0.1:8000. Please start the FastAPI backend in Terminal.",
        })
      );
    }
  });
}

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    host: true,
    port: 5173,
    proxy: {
      "/api": {
        target: "http://127.0.0.1:8000",
        changeOrigin: true,
        configure: attachProxyErrorHandler,
      },
      "/uploads": {
        target: "http://127.0.0.1:8000",
        changeOrigin: true,
        configure: attachProxyErrorHandler,
      },
    },
  },
});
