import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    // PWA: manifest (bisa di-install) + service worker (app shell tetap terbuka saat offline).
    // Data API TIDAK di-cache oleh service worker; itu ditangani IndexedDB (lihat src/lib/idb.js).
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["icons/apple-touch-icon.png"],
      manifest: {
        name: "OnTrack - Timer Produktivitas",
        short_name: "OnTrack",
        description: "Catat waktu kegiatanmu per kategori, tetap bisa dipakai saat offline.",
        lang: "id",
        start_url: "./",
        scope: "./",
        display: "standalone",
        orientation: "portrait-primary",
        background_color: "#f6efe0",
        theme_color: "#f6efe0",
        icons: [
          { src: "icons/icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "icons/icon-512.png", sizes: "512x512", type: "image/png" },
          { src: "icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,png,svg,webmanifest,woff2}"],
        // Navigasi apa pun (mis. refresh saat offline) dijawab dengan app shell.
        navigateFallback: "index.html",
        navigateFallbackDenylist: [/\/api\//, /\/uploads\//],
        cleanupOutdatedCaches: true,
        runtimeCaching: [
          {
            // CSS Google Fonts
            urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
            handler: "StaleWhileRevalidate",
            options: { cacheName: "google-fonts-css" },
          },
          {
            // File font
            urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
            handler: "CacheFirst",
            options: {
              cacheName: "google-fonts-files",
              expiration: { maxEntries: 20, maxAgeSeconds: 60 * 60 * 24 * 365 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            // Foto profil dari server
            urlPattern: ({ request }) => request.destination === "image",
            handler: "StaleWhileRevalidate",
            options: {
              cacheName: "images",
              expiration: { maxEntries: 60, maxAgeSeconds: 60 * 60 * 24 * 30 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
    }),
  ],
  // Pakai path relatif agar hasil build bisa ditaruh di subfolder hosting.
  base: "./",
  test: {
    environment: "node",
    // Test tidak boleh bergantung pada .env lokal.
    env: { VITE_API_URL: "/api" },
    setupFiles: ["./src/test/setup.js"],
    include: ["src/**/*.test.{js,jsx}"],
    css: false,
  },
});
