/// <reference lib="esnext" />
/// <reference lib="webworker" />
import type { PrecacheEntry, SerwistGlobalConfig, RuntimeCaching } from 'serwist';
import { Serwist, CacheFirst, CacheableResponsePlugin, ExpirationPlugin, NetworkFirst } from 'serwist';

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
  }
}

declare const self: ServiceWorkerGlobalScope;

// API responses are never cached. The navigation shell and versioned static assets may be cached.
const runtimeCaching: RuntimeCaching[] = [
  {
    matcher: ({ request, sameOrigin }) => sameOrigin && request.mode === "navigate" && !new URL(request.url).pathname.startsWith("/api/"),
    handler: new NetworkFirst({ cacheName: "task-tracker-navigation", networkTimeoutSeconds: 3, plugins: [new CacheableResponsePlugin({ statuses: [200] }), new ExpirationPlugin({ maxEntries: 20, maxAgeSeconds: 60 * 60 * 24 * 7 })] }),
  },
  {
    matcher: ({ request, sameOrigin }) => sameOrigin && ["style", "script", "font", "image"].includes(request.destination) && !new URL(request.url).pathname.startsWith("/api/"),
    handler: new CacheFirst({ cacheName: "task-tracker-static", plugins: [new CacheableResponsePlugin({ statuses: [0, 200] }), new ExpirationPlugin({ maxEntries: 80, maxAgeSeconds: 60 * 60 * 24 * 30 })] }),
  },
];

const serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST,
  skipWaiting: true,
  clientsClaim: true,
  runtimeCaching,
  fallbacks: {
    entries: [{
      url: "/offline-today",
      matcher: ({ request }) => request.mode === "navigate" && new URL(request.url).pathname === "/today",
    }],
  },
});

serwist.addEventListeners();
