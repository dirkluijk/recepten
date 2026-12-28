import { execSync } from "node:child_process";
import { cloudflare } from "@cloudflare/vite-plugin";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";
import { menuCache } from "./src/menu/cache.ts";
import { apiCache, photoCache } from "./src/offline/caches.ts";
import { openPage } from "./src/offline/navigation.ts";

// The version line on the Mijn page (src/offline/VersionLine.tsx).
function gitSha(): string {
  try {
    return execSync("git rev-parse --short HEAD", { encoding: "utf8" }).trim();
  } catch {
    return "dev";
  }
}

// RECEPTEN_STATE moves local bindings data elsewhere, so e2e runs never touch the dev database.
const statePath = process.env.RECEPTEN_STATE;

export default defineConfig({
  define: {
    __APP_VERSION__: JSON.stringify(gitSha()),
    __BUILD_TIME__: JSON.stringify(new Date().toISOString()),
  },
  plugins: [
    react(),
    cloudflare({
      persistState: statePath ? { path: statePath } : true,
      // Workers AI only runs remotely and needs a Wrangler login. Set RECEPTEN_REMOTE_AI=1 to use
      // it in dev; CI and e2e run without it.
      remoteBindings: process.env.RECEPTEN_REMOTE_AI === "1",
    }),
    VitePWA({
      // A new service worker takes over at once (skipWaiting below), but the open page keeps
      // running until the user taps Vernieuwen (src/offline/UpdatePrompt.tsx).
      registerType: "prompt",
      injectRegister: null,
      manifest: {
        name: "Ons receptenboek ♡",
        short_name: "Recepten ♡",
        description: "Onze recepten, ook offline.",
        lang: "nl",
        start_url: "/",
        display: "standalone",
        background_color: "#FBF7F0",
        theme_color: "#FBF7F0",
        icons: [
          { src: "/icons/book-64.png", sizes: "64x64", type: "image/png" },
          { src: "/icons/book-192.png", sizes: "192x192", type: "image/png" },
          { src: "/icons/book-512.png", sizes: "512x512", type: "image/png" },
          {
            src: "/icons/book-maskable-192.png",
            sizes: "192x192",
            type: "image/png",
            purpose: "maskable",
          },
          {
            src: "/icons/book-maskable-512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,svg,png,ico}", "**/*-latin-*.woff2"],
        // The first install still takes over the open page, so offline caching starts at once.
        clientsClaim: true,
        // A waiting worker could never replace one that serves a broken page: a page that fails
        // to start never shows the Vernieuwen prompt.
        skipWaiting: true,
        // Navigations go to the network first (runtimeCaching below), so the precache must not
        // answer them: not as the SPA fallback and not for "/" as the directory index.
        navigateFallback: null,
        directoryIndex: null,
        cleanupOutdatedCaches: true,
        // Push and notification taps for the freezer reminders.
        importScripts: ["/push-sw.js"],
        runtimeCaching: [
          {
            // Pages come from the network, so they point at the hashed files of the live deploy.
            // The precached index.html only opens offline or after 3 s (src/offline/navigation.ts):
            // served first, it outlives the deploy it belongs to and loads files that are gone.
            // The cast only satisfies the Workers Request type in this config's types.
            urlPattern: ({ request, url }) =>
              (request as { mode?: string }).mode === "navigate" &&
              !url.pathname.startsWith("/api/"),
            handler: openPage,
          },
          {
            // The private week menu, for reading this and next week, Inspiratie and Vriezer
            // offline. Only 200 answers are kept, so a signed-out visitor (401) never fills it;
            // logging out deletes the cache.
            urlPattern: ({ url, sameOrigin }) =>
              sameOrigin &&
              (url.pathname.startsWith("/api/menu/weeks/") ||
                url.pathname === "/api/menu/ideas" ||
                url.pathname === "/api/menu/freezer"),
            handler: "NetworkFirst",
            options: {
              cacheName: menuCache,
              networkTimeoutSeconds: 4,
              cacheableResponse: { statuses: [200] },
              expiration: { maxEntries: 10 },
            },
          },
          {
            urlPattern: ({ url, sameOrigin }) =>
              sameOrigin && url.pathname.startsWith("/api/photos/"),
            handler: "CacheFirst",
            // Photos of recipes you looked at, at most 150 and for half a year.
            options: {
              cacheName: photoCache,
              expiration: {
                maxEntries: 150,
                maxAgeSeconds: 180 * 24 * 60 * 60,
                purgeOnQuotaError: true,
              },
              cacheableResponse: { statuses: [200] },
            },
          },
          {
            // Public reads only: auth and edit responses never go into the cache.
            urlPattern: ({ url, sameOrigin }) =>
              sameOrigin && /^\/api\/(chapters|labels|units|recipes)(\/|$)/.test(url.pathname),
            handler: "NetworkFirst",
            options: { cacheName: apiCache, networkTimeoutSeconds: 4 },
          },
        ],
      },
    }),
  ],
});
