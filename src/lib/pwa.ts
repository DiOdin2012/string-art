const PREVIEW_HOST = 'id-preview--478a162b-2dcf-4cca-9199-887b4b79b915.lovable.app';

async function unregisterAppWorker() {
  if (!('serviceWorker' in navigator)) return;
  const registrations = await navigator.serviceWorker.getRegistrations();
  await Promise.all(registrations.map(async (registration) => {
    const scripts = [registration.active, registration.waiting, registration.installing]
      .map((worker) => worker?.scriptURL)
      .filter((url): url is string => Boolean(url));
    if (scripts.some((url) => new URL(url).pathname === '/sw.js')) await registration.unregister();
  }));
}

function mustRefuseRegistration() {
  const hostname = window.location.hostname.toLowerCase();
  const firstLabel = hostname.split('.')[0] ?? '';
  const previewHost = PREVIEW_HOST.toLowerCase();
  const lovablePreview = /\.(?:lovable\.app|gpt-eng\.com|gptengineer\.run)$/.test(hostname)
    && /^(?:id-preview|preview)(?:-[a-z0-9]+)?--.+$/.test(firstLabel);
  const projectDevelopment = /\.(?:lovable\.app|gpt-eng\.com|gptengineer\.run)$/.test(hostname)
    && /^project--.+-dev$/.test(firstLabel);
  return !import.meta.env.PROD
    || window.self !== window.top
    || hostname === previewHost
    || lovablePreview
    || projectDevelopment
    || hostname === 'lovableproject.com'
    || hostname.endsWith('.lovableproject.com')
    || hostname === 'lovableproject-dev.com'
    || hostname.endsWith('.lovableproject-dev.com')
    || hostname === 'beta.lovable.dev'
    || hostname.endsWith('.beta.lovable.dev')
    || new URLSearchParams(window.location.search).get('sw') === 'off';
}

/** Único ponto de registo do service worker; nunca regista no editor ou nos previews. */
export async function registerAppServiceWorker() {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
  if (mustRefuseRegistration()) {
    await unregisterAppWorker();
    return;
  }
  const { registerSW } = await import('virtual:pwa-register');
  await registerSW({ immediate: true });
  const registration = await navigator.serviceWorker.getRegistration();
  if (!registration) return;
  try {
    const cache = await caches.open(`workbox-runtime-${registration.scope}`);
    const path = window.location.pathname;
    if (!(await cache.match(path))) await cache.add(path);
  } catch {
    // A página volta a ser guardada pela regra de navegação numa visita posterior.
  }
}
