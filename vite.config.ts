import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { cloudflare } from "@cloudflare/vite-plugin";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  plugins: [
    react(),
    cloudflare(),
    VitePWA({
      registerType: "autoUpdate",
      // The site is behind Cloudflare Access: without credentials the manifest request is
      // redirected to the login page and Android refuses to install the app.
      useCredentials: true,
      includeAssets: ["favicon.ico", "apple-touch-icon-180x180.png", "icon.svg"],
      manifest: {
        id: "/",
        name: "KUV100 Car Tracker",
        short_name: "Car Tracker",
        description: "Fuel, maintenance and reminders for the KUV100.",
        lang: "fr",
        start_url: "/",
        scope: "/",
        display: "standalone",
        orientation: "portrait",
        background_color: "#f3f4f1",
        theme_color: "#0e6b62",
        // Android needs PNG icons (192 and 512) to offer install; SVG alone is not enough.
        // Generated from public/icon.svg with `npx pwa-assets-generator` (pwa-assets.config.ts).
        icons: [
          { src: "pwa-64x64.png", sizes: "64x64", type: "image/png" },
          { src: "pwa-192x192.png", sizes: "192x192", type: "image/png" },
          { src: "pwa-512x512.png", sizes: "512x512", type: "image/png", purpose: "any" },
          { src: "maskable-icon-512x512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      // /cdn-cgi/ is Cloudflare's own (log out): it must reach the network, not the cached app.
      workbox: { navigateFallbackDenylist: [/^\/api\//, /^\/cdn-cgi\//] },
    }),
  ],
  test: { include: ["src/**/*.test.ts"] },
});
