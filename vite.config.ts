// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - TanStack devtools (dev-only, first), tanstackStart, viteReact, tailwindcss, tsConfigPaths,
//     nitro (build-only using cloudflare as a default target), VITE_* env injection, @ path alias,
//     React/TanStack dedupe, error logger plugins, and sandbox detection (port/host/strictPort).
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "@lovable.dev/vite-tanstack-config";

const projectDirectory = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  vite: {
    server: {
      proxy: {
        "/api/jelaskan": {
          target: "http://127.0.0.1:3001",
        },
        "/api/chat": {
          target: "http://127.0.0.1:3001",
        },
      },
    },
    resolve: {
      alias: [
        {
          find: /^rpc-websockets$/,
          replacement: path.resolve(
            projectDirectory,
            "node_modules/rpc-websockets/dist/index.browser.mjs",
          ),
        },
      ],
    },
  },
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
});
