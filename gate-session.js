function requestWorker(worker, message, timeoutMs = 10000) {
  const container = navigator.serviceWorker;
  const requestId = crypto.randomUUID();
  return new Promise((resolve, reject) => {
    let timer;
    function cleanup() {
      clearTimeout(timer);
      container.removeEventListener('message', received);
    }
    function received(event) {
      if (event.source !== worker || !event.data || event.data.request_id !== requestId) return;
      cleanup();
      if (event.data.error) reject(new Error(String(event.data.error)));
      else resolve(event.data);
    }
    container.addEventListener('message', received);
    container.startMessages?.();
    timer = setTimeout(() => {
      cleanup();
      reject(new Error('The preview session did not respond. Reset sign-in and try again.'));
    }, timeoutMs);
    try {
      worker.postMessage({ ...message, request_id: requestId });
    } catch (error) {
      cleanup();
      reject(error);
    }
  });
}
/* global requestWorker */
(() => {
  const url = new URL(location.href);
  let hidden = false;
  let previousVisibility = '';
  function hide() {
    if (hidden) return;
    previousVisibility = document.documentElement.style.visibility;
    document.documentElement.style.visibility = 'hidden';
    hidden = true;
  }
  if (url.searchParams.has('__bf_ticket')) {
    url.searchParams.delete('__bf_ticket');
    history.replaceState(history.state, '', url.pathname + url.search + url.hash);
  }
  function lock() {
    hide();
    // A relative base comes from the installed worker, not the current deep route.
    navigator.serviceWorker.getRegistration().then((registration) => {
      location.replace(registration?.scope ?? url.pathname);
    });
  }
  async function check() {
    const worker = navigator.serviceWorker.controller;
    if (!worker) {
      lock();
      return;
    }
    try {
      const result = await requestWorker(worker, { type: 'protected-pages:status' }, 5000);
      if (!result?.unlocked) lock();
      else if (hidden) {
        document.documentElement.style.visibility = previousVisibility;
        hidden = false;
      }
    } catch {
      lock();
    }
  }
  // A restored page must not display a previous decrypted session after sign-out.
  globalThis.addEventListener('pageshow', () => {
    void check();
  });
  // A BFCache snapshot contains hidden content until its next successful session check.
  globalThis.addEventListener('pagehide', hide);
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    void check();
  });
  navigator.serviceWorker.addEventListener('message', ({ data }) => {
    if (data?.type === 'protected-pages:locked') {
      lock();
    }
  });
})();
