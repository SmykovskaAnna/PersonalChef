const offlineNotice = document.querySelector('#offline-notice');

function updateConnectionStatus() {
  offlineNotice.hidden = navigator.onLine;
}

async function registerServiceWorker() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) {
    return;
  }

  const appBase = new URL(import.meta.env.BASE_URL, document.baseURI);
  const workerUrl = new URL('service-worker.js', appBase);

  try {
    await navigator.serviceWorker.register(workerUrl);
  } catch (error) {
    console.warn('Personal Chef could not enable offline loading.', error);
  }
}

window.addEventListener('online', updateConnectionStatus);
window.addEventListener('offline', updateConnectionStatus);
window.addEventListener('pageshow', updateConnectionStatus);
updateConnectionStatus();
window.addEventListener('load', registerServiceWorker, { once: true });