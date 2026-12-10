const OFFLINE_MEDIA_CACHE_PREFIX = "zelo-offline-media";

/**
 * Remove o app shell antigo: service workers e caches de código.
 * O cache de mídia offline é preservado para não apagar fotos e anexos.
 */
export async function clearAppCaches() {
  if ("serviceWorker" in navigator) {
    const registrations = await navigator.serviceWorker.getRegistrations();
    await Promise.all(registrations.map((registration) => registration.unregister()));
  }

  if ("caches" in window) {
    const cacheNames = await caches.keys();
    await Promise.all(
      cacheNames
        .filter((cacheName) => !cacheName.startsWith(OFFLINE_MEDIA_CACHE_PREFIX))
        .map((cacheName) => caches.delete(cacheName)),
    );
  }
}

/**
 * Aplica uma atualização do PWA sem deixar o navegador preso na versão antiga.
 * Limpa o cache antes de recarregar para buscar o bundle novo no servidor.
 */
export async function applyAppUpdate(reload: () => void = () => window.location.reload()) {
  await clearAppCaches();
  reload();
}
