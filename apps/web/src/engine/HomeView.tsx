// Home: four subject tiles, then the experiments of the chosen subject as cards, and the entry for a new chapter (scan,
// PDF, or typed words). Everything here is text, CSS and one small icon set: no images, no 3D, so it appears at once.
import { useState } from 'react';
import './home.css';
import { LISTINGS, listingsFor, prefetch, type Listing } from './registry';
import { SUBJECTS as SHELVES } from '../lib/catalog';
import { AddSheet } from '../library/AddSheet';
import { Icon } from '../components/Icon';
import { getLanguage, setLanguage, type Lang } from '../lib/prefs';
import { navigate } from '../lib/nav';
import { tap } from '../lib/haptics';
import { journeyProgress } from '../lib/journey';
import { devOn, toggleDev } from './dev';
import type { CaptureResult } from '../lib/capture';
import type { SubjectId } from './spec';

const SENSOR: Record<string, { icon: string; en: string; ta: string }> = {
  motion: { icon: 'motion', en: 'Motion sensor', ta: 'இயக்க சென்சார்' }, magnet: { icon: 'bolt', en: 'Compass', ta: 'திசைகாட்டி' }, mic: { icon: 'mic', en: 'Microphone', ta: 'மைக்' },
  camera: { icon: 'camera', en: 'Camera', ta: 'கேமரா' }, touch: { icon: 'hand', en: 'Touch', ta: 'தொடுதல்' }, none: { icon: 'spark', en: 'No sensor', ta: 'சென்சார் இல்லை' },
};
const SUBJECTS: { id: SubjectId; en: string; ta: string; color: string; icon: string }[] = [
  { id: 'physics', en: 'Physics', ta: 'இயற்பியல்', color: '#22d3ee', icon: 'bolt' }, { id: 'chemistry', en: 'Chemistry', ta: 'வேதியியல்', color: '#a78bfa', icon: 'shapes' },
  { id: 'biology', en: 'Biology', ta: 'உயிரியல்', color: '#f472b6', icon: 'heart' }, { id: 'maths', en: 'Maths', ta: 'கணிதம்', color: '#a3e635', icon: 'grid' },
];
const T = { new: { en: 'Bring any textbook', ta: 'எந்தப் பாடநூலையும் கொண்டுவாருங்கள்' }, newSub: { en: 'Scan a page, a PDF, or type an idea', ta: 'பக்கம், PDF, அல்லது கருத்தைத் தட்டச்சு செய்யுங்கள்' }, offline: { en: 'Offline', ta: 'இணையமின்றி' }, min: { en: 'min', ta: 'நிமி' }, cls: { en: 'Class', ta: 'வகுப்பு' }, exp: { en: 'experiments', ta: 'சோதனைகள்' }, more: { en: 'More', ta: 'மேலும்' }, tutor: { en: 'Pendulum chapter with the AI tutor', ta: 'AI ஆசிரியருடன் ஊசல் பாடம்' }, show: { en: 'Show & Learn: point at anything', ta: 'காட்டிக் கற்க: எதையும் காட்டுங்கள்' }, lib: { en: '3D library', ta: '3D நூலகம்' }, reel: { en: 'Demo reel', ta: 'டெமோ ரீல்' }, auto: { en: 'Guided demo', ta: 'வழிகாட்டும் டெமோ' }, cont: { en: 'Continue', ta: 'தொடர்' } };

type Props = { onScan: () => void; onCapture: (r: CaptureResult, source: 'photo' | 'pdf') => void; onConcept: (text: string) => void };
export function HomeView({ onScan, onCapture, onConcept }: Props) {
  const [lang, setLang] = useState<Lang>(getLanguage());
  const [subject, setSubject] = useState<SubjectId>('physics');
  const [add, setAdd] = useState(false);
  const [dev, setDev] = useState(devOn());
  const taps = useState({ n: 0, at: 0 })[0];
  const progress = journeyProgress();
  const list = listingsFor(subject), subj = SUBJECTS.find((s) => s.id === subject)!;
  const open = (l: Listing, auto = false) => { tap(); navigate(`/lab/${l.id}${auto ? '?auto=1' : ''}`); };
  return (
    <main className="home" style={{ ['--c' as string]: subj.color }}>
      <header className="home-top">
        <div className="home-brand" onClick={() => { const now = Date.now(); taps.n = now - taps.at < 700 ? taps.n + 1 : 1; taps.at = now; if (taps.n >= 7) { taps.n = 0; toggleDev(); setDev(devOn()); } }}><span className="home-dot" />VIGYAN <b>LENS</b></div>
        <button className="home-ic" onClick={() => { const l: Lang = lang === 'en' ? 'ta' : 'en'; setLanguage(l); setLang(l); }} aria-label="Language">{lang === 'en' ? 'த' : 'En'}</button>
        <button className="home-ic" onClick={() => navigate('/settings')} aria-label="Settings"><Icon name="sliders" size={20} /></button>
      </header>

      <button className="home-new" onClick={() => { tap(); setAdd(true); }}>
        <Icon name="camera" size={22} /><span><b>{T.new[lang]}</b><small>{T.newSub[lang]}</small></span><Icon name="next" size={18} />
      </button>

      <section className="home-tiles" aria-label="Subjects">
        {SUBJECTS.map((s) => (
          <button key={s.id} className={`home-tile ${subject === s.id ? 'on' : ''}`} style={{ ['--c' as string]: s.color }} onClick={() => { tap(); setSubject(s.id); }}>
            <Icon name={s.icon} size={26} /><b>{s[lang]}</b><small>{LISTINGS.filter((l) => l.subject === s.id).length} {T.exp[lang]}</small>
          </button>
        ))}
      </section>

      <section className="home-cards" aria-live="polite">
        {list.map((l) => {
          const sn = SENSOR[l.sensor] ?? SENSOR.none!;
          return (
            <div className="xcard" key={l.id}>
              <button className="xcard-main" data-id={l.id} onPointerDown={() => prefetch(l.id)} onClick={() => open(l)}>
                <span className="xcard-ic"><Icon name={sn.icon} size={22} /></span>
                <span className="xcard-t"><b>{l.title[lang]}</b><small>{l.blurb[lang]}</small>
                  <span className="xcard-chips"><i>{T.cls[lang]} {l.level}</i><i><Icon name={sn.icon} size={12} /> {sn[lang]}</i><i className="ok">✓ {T.offline[lang]}</i><i>~{l.minutes} {T.min[lang]}</i></span>
                </span>
                <Icon name="next" size={18} />
              </button>
              {dev && <button className="xcard-auto" onClick={() => open(l, true)} aria-label={`${T.auto[lang]}: ${l.title.en}`}><Icon name="play" size={14} /> {T.auto[lang]}</button>}
            </div>
          );
        })}
      </section>

      <section className="home-more">
        <h3>{T.more[lang]}</h3>
        {progress && <button className="xlink" onClick={() => { tap(); navigate('/chapter/simple-pendulum'); }}><Icon name="play" size={16} /> {T.cont[lang]}: {progress.next}</button>}
        <button className="xlink" onClick={() => { tap(); navigate('/chapter/simple-pendulum'); }}><Icon name="bookOpen" size={16} /> {T.tutor[lang]}</button>
        <button className="xlink" onClick={() => { tap(); navigate('/world'); }}><Icon name="eye" size={16} /> {T.show[lang]}</button>
        <button className="xlink" onClick={() => { tap(); navigate('/library'); }}><Icon name="shapes" size={16} /> {T.lib[lang]}</button>
        {dev && <button className="xlink hot" onClick={() => { tap(); navigate('/lab/magnet?auto=1&reel=1'); }}><Icon name="play" size={16} /> {T.reel[lang]}</button>}
      </section>
      {add && <AddSheet onClose={() => setAdd(false)} onScan={() => { setAdd(false); onScan(); }} onCapture={(r, s) => { setAdd(false); onCapture(r, s); }} onConcept={(t) => { setAdd(false); onConcept(t); }} />}
    </main>
  );
}
