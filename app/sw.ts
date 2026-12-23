/// <reference lib="esnext" />
/// <reference lib="webworker" />
import type { PrecacheEntry, SerwistGlobalConfig, RuntimeCaching } from 'serwist';
import { Serwist, NetworkOnly } from 'serwist';

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
  }
}

declare const self: ServiceWorkerGlobalScope;

// Only the generic fallback and build assets may persist across sessions.
const runtimeCaching: RuntimeCaching[] = [{
  matcher: ({ request, sameOrigin, url }) => sameOrigin && request.mode === 'navigate' && url.pathname === '/today',
  handler: new NetworkOnly(),
}];

// Refresh the fallback whenever a build changes the scripts it references.
const assets = self.__SW_MANIFEST ?? [];
const revision = JSON.stringify(assets).split('').reduce((hash, ch) => (Math.imul(hash, 31) + ch.charCodeAt(0)) >>> 0, 0);
const serwist = new Serwist({
  precacheEntries: [...assets, { url: '/offline-today', revision: String(revision) }],
  // Activate updates after existing tabs close.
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
