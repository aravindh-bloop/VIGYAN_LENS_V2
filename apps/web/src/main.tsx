import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import { App } from './App';
import { ensureChapterLesson } from './lib/chapter';
import { apiBase } from './lib/config';
import { applyDemoMode } from './lib/demo';
import { installNativeHandlers, isNative } from './lib/native';

installNativeHandlers();
// Wake the server now: on a free host it sleeps when idle and needs a while to start.
if (apiBase()) fetch(`${apiBase()}/api/health`, { cache: 'no-store' }).catch(() => {});
applyDemoMode();
// Get the spotlight chapter ready in the background so it opens at once.
if (!isNative || apiBase()) setTimeout(() => ensureChapterLesson().catch(() => {}), 1200);

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
