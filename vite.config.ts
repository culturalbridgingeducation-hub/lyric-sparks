import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { readFileSync } from "node:fs";

/**
 * Emits sw.js at build time with the full list of built files, so the app
 * works offline from the very first visit (not only after a second load).
 */
function serviceWorker(): Plugin {
  return {
    name: "provoke-service-worker",
    apply: "build",
    generateBundle(_options, bundle) {
      const files = Object.keys(bundle).filter((f) => !f.endsWith(".map"));
      const staticFiles = ["manifest.webmanifest", "icon-192.png", "icon-512.png", "apple-touch-icon.png", "icon.svg"];
      const precache = ["./", ...files, ...staticFiles].map((f) => (f === "./" ? f : `./${f}`));
      const version = Date.now().toString(36);
      const template = readFileSync(new URL("./src/sw-template.js", import.meta.url), "utf8");
      this.emitFile({
        type: "asset",
        fileName: "sw.js",
        source: template
          .replace("__PRECACHE__", JSON.stringify(precache))
          .replace("__VERSION__", version),
      });
    },
  };
}

export default defineConfig({
  base: "./",
  plugins: [react(), serviceWorker()],
  test: {
    environment: "node",
  },
});
