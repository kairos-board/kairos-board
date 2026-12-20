// Service worker de emergencia: apaga la PWA en los navegadores que ya la tienen.
// Úsalo solo si una versión publicada del SW sale rota. Pasos:
//   1. pnpm --filter ./packages/web build
//   2. cp packages/web/scripts/sw-emergencia.js packages/web/dist/sw.js
//   3. Despliega ese dist (CI o `wrangler pages deploy packages/web/dist`).
// Como /sw.js se sirve con no-cache, cada navegador lo toma en su siguiente visita: borra las cachés
// kairos-static-*, se da de baja y recarga las pestañas. Después vuelve a desplegar una versión buena.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => {
  e.waitUntil(
    (async () => {
      for (const k of await caches.keys()) if (k.startsWith("kairos-static-")) await caches.delete(k);
      await self.registration.unregister();
      for (const c of await self.clients.matchAll({ type: "window" })) c.navigate(c.url);
    })(),
  );
});
