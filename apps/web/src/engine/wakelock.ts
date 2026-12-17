// Keep the screen on only while an experiment is open; let go the moment it closes or the app is hidden.
let lock: WakeLockSentinel | null = null;
let wanted = false;
async function take() { try { if (wanted && !document.hidden && !lock) { lock = await navigator.wakeLock?.request('screen'); lock?.addEventListener('release', () => { lock = null; }); } } catch { /* not allowed */ } }
document.addEventListener('visibilitychange', () => { if (!document.hidden) void take(); });
export function holdScreen() { wanted = true; void take(); }
export function freeScreen() { wanted = false; void lock?.release().catch(() => {}); lock = null; }
