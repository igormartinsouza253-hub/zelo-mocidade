import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { VitePWA } from "vite-plugin-pwa";
import packageJson from "./package.json";

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
  define: {
    __APP_VERSION__: JSON.stringify(packageJson.version),
    __APP_BUILD_ID__: JSON.stringify(
      process.env.VERCEL_DEPLOYMENT_ID?.slice(-7) ||
      process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ||
      `local-${new Date().toISOString().slice(0, 10)}`,
    ),
  },
  server: {
    host: "::",
    port: 8080,
  },
  plugins: [
    react(),
    VitePWA({
      registerType: "prompt",
      includeAssets: ["favicon.ico", "robots.txt", "placeholder.svg"],
      workbox: {
        // O bundle atual passa de 2MiB; aumentamos o limite para evitar falha no build.
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        // ExcelJS e jsPDF (~1,3 MB) só existem para exportar planilha/PDF. Fora do
        // precache, instalação e atualização do PWA ficam bem mais leves; o
        // runtimeCaching abaixo os guarda a partir do primeiro uso.
        globIgnores: ["**/*exceljs*.js", "**/*jspdf*.js"],
        // Mantém um ponto de entrada estável para notificações push em segundo plano.
        importScripts: ["/push-sw.js"],
        navigateFallback: "index.html",
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/.*\.supabase\.co\/storage\/v1\/object\//i,
            handler: "CacheFirst",
            options: {
              cacheName: "zelo-offline-media-v2",
              expiration: {
                maxEntries: 1000,
                maxAgeSeconds: 60 * 60 * 24 * 180,
              },
              cacheableResponse: {
                statuses: [0, 200],
              },
            },
          },
          {
            // Chunks de exportação ficam fora do precache; aqui são guardados depois
            // da primeira carga para que exportar volte a funcionar offline.
            urlPattern: /\/assets\/(?:exceljs|jspdf)[^/]*\.js$/i,
            handler: "CacheFirst",
            options: {
              cacheName: "zelo-offline-export-v1",
              expiration: {
                maxEntries: 8,
                maxAgeSeconds: 60 * 60 * 24 * 180,
              },
              cacheableResponse: {
                statuses: [0, 200],
              },
            },
          },
        ],
      },
      manifest: {
        id: "/",
        name: "Zelo Mocidade",
        short_name: "Zelo",
        description: "Gestão e controle de frequência para Reunião de Jovens.",
        start_url: ".",
        scope: ".",
        display: "standalone",
        orientation: "portrait",
        background_color: "#fafafa",
        theme_color: "#fafafa",
        icons: [
          {
            src: "/pwa-192.png",
            sizes: "192x192",
            type: "image/png",
            purpose: "any",
          },
          {
            src: "/pwa-512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "any maskable",
          },
        ],
      },
      devOptions: {
        enabled: mode === "development",
      },
    }),
  ].filter(Boolean),
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes("node_modules")) return;

          const normalizedId = id.replace(/\\/g, "/");

          if (id.includes("react-big-calendar")) return "calendar-vendor";
          if (id.includes("recharts")) return "charts-vendor";
          if (id.includes("@tiptap") || id.includes("react-markdown")) return "editor-vendor";
          if (id.includes("@supabase")) return "supabase-vendor";
          if (id.includes("@radix-ui") || id.includes("vaul") || id.includes("cmdk")) return "ui-vendor";
          if (id.includes("date-fns")) return "date-vendor";
          if (id.includes("xlsx")) return "xlsx-vendor";
          if (
            normalizedId.includes("/node_modules/react/") ||
            normalizedId.includes("/node_modules/react-dom/") ||
            normalizedId.includes("/node_modules/scheduler/")
          ) {
            return "react-vendor";
          }
        },
      },
    },
  },
}));
