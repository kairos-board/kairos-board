// Registro del service worker (E4): main.tsx lo llama al arrancar. Para apagarlo en una emergencia, ver scripts/sw-emergencia.js.
// Solo en producción y si el navegador lo admite.
export function registrarSW(): void {
  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;
  void navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {
    // sin service worker la web sigue funcionando
  });
}
