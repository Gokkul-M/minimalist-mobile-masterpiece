// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - TanStack devtools (dev-only, first), tanstackStart, viteReact, tailwindcss, tsConfigPaths,
//     nitro (build-only using cloudflare as a default target), VITE_* env injection, @ path alias,
//     React/TanStack dedupe, error logger plugins, and sandbox detection (port/host/strictPort).
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  vite: {
    plugins: [VitePWA({
      registerType: "autoUpdate",
      injectRegister: null,
      filename: "sw.js",
      manifest: false,
      devOptions: { enabled: false },
      // TanStack Start + Nitro emits the client bundle to .output/public; write the worker there so it is served at /sw.js.
      outDir: ".output/public",
      workbox: {
        navigateFallback: null,
        // Store screenshots are only for install prompts; don't download them for offline use.
        globIgnores: ["**/screenshots/**", "**/.well-known/**"],
        runtimeCaching: [
          { urlPattern: ({ request, url }) => request.mode === "navigate" && url.pathname !== "/~oauth", handler: "NetworkFirst", options: { cacheName: "ledgerly-pages", expiration: { maxEntries: 30 } } },
          { urlPattern: ({ request, url }) => url.origin === self.location.origin && ["script", "style", "font", "image"].includes(request.destination), handler: "CacheFirst", options: { cacheName: "ledgerly-assets", expiration: { maxEntries: 100 } } },
        ],
      },
    })],
  },
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
});
