// Tiny client routing: pushState plus an event the app listens to.
export function navigate(path: string, replace = false) {
  if (replace) history.replaceState(null, '', path); else history.pushState(null, '', path);
  window.dispatchEvent(new Event('vl:navigate'));
}
