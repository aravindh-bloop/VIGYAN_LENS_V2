// A streamed explanation, with an English / Tamil switch. For a pendulum lesson it compares the prediction with the
// measurement; for any other page it explains the idea.
import { useEffect, useState } from 'react';
import { streamExplanation } from '../lib/agent';
import { getLanguage, setLanguage, type Lang } from '../lib/prefs';
import { speak, stopSpeaking } from '../lib/speech';
import { GeminiSpark } from './GeminiSpark';
import { Icon } from './Icon';

/** The few Markdown marks the models use (**bold**, *italic*), drawn as text styles; anything else stays as written. */
function Rich({ text }: { text: string }) {
  const parts = text.replace(/^#+\s*/gm, '').split(/(\*\*[^*]+\*\*|\*[^*\s][^*]*\*)/g);
  return <>{parts.map((p, i) => p.startsWith('**') && p.endsWith('**') && p.length > 4 ? <b key={i}>{p.slice(2, -2)}</b> : p.startsWith('*') && p.endsWith('*') && p.length > 2 ? <i key={i}>{p.slice(1, -1)}</i> : p)}</>;
}

export function ExplainCard({ lessonId, prediction, result, verdict, title = 'Explanation', fallback }: { lessonId: string; prediction?: string; result?: string; verdict?: string; title?: string; /** what to say with no server */ fallback?: (lang: Lang) => string }) {
  const [lang, setLang] = useState<Lang>(getLanguage());
  const [text, setText] = useState('');
  const [state, setState] = useState<'loading' | 'done' | 'failed'>('loading');
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const ac = new AbortController();
    setText(''); setState('loading'); setError('');
    streamExplanation(lessonId, { language: lang, prediction, result, verdict }, setText, ac.signal)
      .then((t) => { setState('done'); void speak(t, lang); })
      .catch((e) => {
        if (ac.signal.aborted) return;
        // no server: the built-in explanation, from the student's own numbers
        if (fallback) { const t = fallback(lang); setText(t); setState('done'); void speak(t, lang); return; }
        setState('failed'); setError(String(e?.message || e));
      });
    return () => { ac.abort(); stopSpeaking(); };
  }, [lessonId, lang, prediction, result, verdict, attempt]);
  return (
    <section className="card explain">
      <div className="card-head">
        <span className="eyebrow">{title}</span>
        <div className="seg small" role="group" aria-label="Language">
          {(['en', 'ta'] as const).map((l) => <button key={l} className={lang === l ? 'on' : ''} onClick={() => { setLanguage(l); setLang(l); }}>{l === 'en' ? 'English' : 'தமிழ்'}</button>)}
        </div>
      </div>
      {state === 'loading' && !text && <><span className="skeleton-line" /><span className="skeleton-line" /><span className="skeleton-line w70" /></>}
      {text && <div className="explain-text" lang={lang}>{text.split(/\n{2,}/).map((p, i) => <p key={i}><Rich text={p} /></p>)}{state === 'loading' && <GeminiSpark state="thinking" size={14} />}</div>}
      {state === 'failed' && <div className="row"><p className="warn small">{error}</p><button className="btn" onClick={() => setAttempt((a) => a + 1)}><Icon name="replay" /> Try again</button></div>}
    </section>
  );
}
