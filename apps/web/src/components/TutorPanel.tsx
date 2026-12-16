// The voice tutor in a lesson: one big talk button, captions of both sides, and a line to type a question.
import { useEffect, useRef, useState } from 'react';
import { LiveTutor, type TutorState } from '../audio/live';
import { Icon } from './Icon';
import { GeminiSpark } from './GeminiSpark';
import { getLanguage } from '../lib/prefs';

const WORDS: Record<TutorState, string> = {
  off: 'Tap to talk to the tutor', connecting: 'Connecting…', ready: 'Tap to talk', listening: 'Listening… tap to stop', thinking: 'Thinking…',
  acting: 'Working…', speaking: 'Speaking… tap to interrupt', interrupted: 'Go ahead', reconnecting: 'Reconnecting…', unavailable: 'The tutor is not available',
};

export function TutorPanel({ lessonId }: { lessonId: string }) {
  const tutor = useRef<LiveTutor | null>(null);
  const [state, setState] = useState<TutorState>('off');
  const [lines, setLines] = useState<{ role: 'user' | 'model'; text: string }[]>([]);
  const [typed, setTyped] = useState('');
  const [note, setNote] = useState('');

  useEffect(() => () => { tutor.current?.stop(); tutor.current = null; }, [lessonId]);

  function ensure() {
    if (!tutor.current) {
      tutor.current = new LiveTutor(lessonId, getLanguage(), {
        onState: (s, detail) => { setState(s); if (s === 'unavailable' && detail) setNote(String(detail)); },
        onTranscript: (role, text, final) => setLines((ls) => {
          const last = ls[ls.length - 1];
          const next = last && last.role === role && !(last as any).final ? [...ls.slice(0, -1), { role, text }] : [...ls, { role, text }];
          if (final) (next[next.length - 1] as any).final = true;
          return next.slice(-6);
        }),
        onGuarded: (m) => setNote(m),
      });
    }
    return tutor.current;
  }
  async function talk() {
    setNote('');
    const t = ensure();
    try {
      if (t.listening) t.mute();
      else await t.listen();
    } catch (e: any) {
      setNote(e?.name === 'NotAllowedError' ? 'Microphone permission is off. Allow it in Settings, or type your question.' : String(e?.message || e));
    }
  }
  async function send() {
    const text = typed.trim(); if (!text) return;
    setTyped(''); setNote('');
    const t = ensure();
    try { await t.connect(); t.sendAsk(text); setLines((ls) => [...ls, { role: 'user' as const, text }].slice(-6)); } catch (e: any) { setNote(String(e?.message || e)); }
  }
  const live = state === 'listening' || state === 'speaking';
  return (
    <section className="tutor card">
      <div className="tutor-lines" aria-live="polite">
        {lines.length === 0 && <p className="muted small">Ask anything about this page, by voice or by typing.</p>}
        {lines.map((l, i) => <p key={i} className={`line ${l.role}`}>{l.text}</p>)}
      </div>
      {note && <p className="small warn" role="status">{note}</p>}
      <button className={`btn talk ${live ? 'live' : ''}`} onClick={talk}>
        {state === 'thinking' || state === 'connecting' ? <GeminiSpark state="thinking" size={20} /> : <Icon name="mic" />} {WORDS[state]}
      </button>
      <form className="ask-row" onSubmit={(e) => { e.preventDefault(); void send(); }}>
        <input className="field" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Type a question" enterKeyHint="send" />
        <button className="icon-btn" type="submit" aria-label="Send"><Icon name="send" /></button>
      </form>
    </section>
  );
}
