// Small preferences kept on the phone.
export type Lang = 'en' | 'ta';
export function getLanguage(): Lang { try { return localStorage.getItem('vl.lang') === 'ta' ? 'ta' : 'en'; } catch { return 'en'; } }
export function setLanguage(l: Lang) { try { localStorage.setItem('vl.lang', l); } catch { /* ok */ } }
