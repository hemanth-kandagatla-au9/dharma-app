import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["favicon.svg"],
      workbox: {
        importScripts: ["push-sw.js"],
      },
      manifest: {
        name: "Dharma Charter",
        short_name: "Dharma",
        description: "Personal and shared dharma, tracked daily.",
        theme_color: "#1b1b1e",
        background_color: "#efeae5",
        display: "standalone",
        start_url: "/",
        icons: [
          { src: "icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "icon-512.png", sizes: "512x512", type: "image/png" }
        ]
      }
    })
  ]
});
