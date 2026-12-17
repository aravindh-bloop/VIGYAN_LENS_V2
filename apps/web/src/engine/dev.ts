// The developer flag: unlocks the guided demo buttons. Seven quick taps on the home screen's logo turn it on or off
// (kept on the phone); development builds always have it.
export const devOn = () => { try { return import.meta.env.DEV || new URLSearchParams(location.search).has('dev') || localStorage.getItem('vl.dev') === '1'; } catch { return false; } };
export const toggleDev = () => { try { localStorage.setItem('vl.dev', localStorage.getItem('vl.dev') === '1' ? '0' : '1'); } catch { /* ok */ } };
