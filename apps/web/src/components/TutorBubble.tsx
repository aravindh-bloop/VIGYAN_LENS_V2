// What the tutor says at the current step, with a speaker to hear it again.
import { Icon } from './Icon';
import { GeminiSpark } from './GeminiSpark';
import { speak } from '../lib/speech';

export function TutorBubble({ text, loading, lang = 'en', offline }: { text: string; loading?: boolean; lang?: 'en' | 'ta'; offline?: boolean }) {
  return (
    <div className="tutor-bubble" aria-live="polite">
      <span className="tutor-avatar"><GeminiSpark state={loading ? 'thinking' : 'idle'} size={18} /></span>
      <div className="tutor-text" lang={lang}>
        {loading && !text ? <><span className="skeleton-line" /><span className="skeleton-line w70" /></> : text.split('\n').map((l, i) => <p key={i}>{l.replace(/\*\*?([^*]+)\*\*?/g, '$1')}</p>)}
        {offline && <span className="small muted">Offline tutor</span>}
      </div>
      {text && <button className="icon-btn small" onClick={() => void speak(text, lang)} aria-label="Read aloud"><Icon name="sound" size={20} /></button>}
    </div>
  );
}
