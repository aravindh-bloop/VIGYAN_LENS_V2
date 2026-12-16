// Settings: the tutor's language and voice, and demo mode. (The server's address is built into the app.)
import { useState } from 'react';
import { Icon } from '../components/Icon';
import { getLanguage, setLanguage, type Lang } from '../lib/prefs';
import { demoMode, setDemoMode } from '../lib/demo';
import { voiceOn, setVoiceOn } from '../lib/speech';

export function SettingsView({ onBack }: { onBack: () => void }) {
  const [lang, setLang] = useState<Lang>(getLanguage());
  const [demo, setDemo] = useState(demoMode());
  const [voice, setVoice] = useState(voiceOn());
  const [sim, setSim] = useState(() => { if (!import.meta.env.DEV) return false; try { return localStorage.getItem('vl.simsensor') === '1'; } catch { return false; } });
  return (
    <main className="page">
      <header className="topbar">
        <button className="icon-btn" onClick={onBack} aria-label="Back"><Icon name="back" /></button>
        <span className="topbar-title">Settings</span>
      </header>
      <section className="card">
        <h2>Tutor language</h2>
        <div className="seg">
          {(['en', 'ta'] as const).map((l) => <button key={l} className={lang === l ? 'on' : ''} onClick={() => { setLang(l); setLanguage(l); }}>{l === 'en' ? 'English' : 'தமிழ் Tamil'}</button>)}
        </div>
      </section>
      <section className="card">
        <label className="toggle"><span><b>Tutor voice</b><br /><span className="small muted">Reads the tutor's words aloud (the phone's own speech).</span></span>
          <input type="checkbox" checked={voice} onChange={(e) => { setVoice(e.target.checked); setVoiceOn(e.target.checked); }} /></label>
        <label className="toggle"><span><b>Demo mode</b><br /><span className="small muted">Bigger text for recording, and the bundled pendulum page is prepared in advance. Measurements stay real.</span></span>
          <input type="checkbox" checked={demo} onChange={(e) => { setDemo(e.target.checked); setDemoMode(e.target.checked); }} /></label>
        {import.meta.env.DEV && (
          <label className="toggle"><span><b>Simulated sensor (dev only)</b><br /><span className="small muted">A synthetic pendulum instead of the motion sensor, for testing on a computer. Not in release builds.</span></span>
            <input type="checkbox" checked={sim} onChange={(e) => { setSim(e.target.checked); try { if (e.target.checked) localStorage.setItem('vl.simsensor', '1'); else localStorage.removeItem('vl.simsensor'); } catch { /* ok */ } }} /></label>
        )}
      </section>
    </main>
  );
}
