// "Learn": the concept card (the idea, the two equations, the facts), like the pendulum's lesson page.
import { useEffect, useState } from 'react';
import { Icon } from '../components/Icon';
import { navigate } from '../lib/nav';
import { getLanguage, setLanguage, type Lang } from '../lib/prefs';
import { speak, stopSpeaking } from '../lib/speech';
import { EQ_CLEAR, EQ_FORM, isBalanced, show } from './chem';
import { CHAPTER, LEARN, LIME_CHAPTER } from './content';
import { useLime } from './store';
import './lime.css';

export function LimeLearnView() {
  const lime = useLime();
  const [lang, setLang] = useState<Lang>(getLanguage());
  useEffect(() => { lime.open(); lime.mark('learn'); return () => stopSpeaking(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <main className="page lesson">
      <header className="topbar">
        <button className="icon-btn" onClick={() => { stopSpeaking(); navigate(`/chapter/${LIME_CHAPTER}`); }} aria-label="Back"><Icon name="back" /></button>
        <span className="topbar-title">{CHAPTER.chapter[lang]}</span>
        <button className="lang-btn" onClick={() => { const l: Lang = lang === 'en' ? 'ta' : 'en'; setLanguage(l); setLang(l); lime.set({ language: l }); }}>{lang === 'en' ? 'தமிழ்' : 'EN'}</button>
      </header>
      <section className="card concept">
        <div className="lime-thumb" aria-hidden="true"><i /><i /><i /></div>
        <div className="concept-body">
          <span className="eyebrow">{lang === 'en' ? 'Concept' : 'கருத்து'}</span>
          <h1>{LEARN.concept[lang]}</h1>
          <p lang={lang}>{LEARN.summary[lang]}</p>
        </div>
        <div className="eq-card">
          {[EQ_FORM, EQ_CLEAR].map((e, i) => (
            <div key={e.id} className="eq"><span className="eq-n">{i + 1}</span><b>{show(e)}</b><small lang={lang}>{e.note[lang]}</small>{isBalanced(e) && <em>✓ {lang === 'en' ? 'atoms balance' : 'அணுக்கள் சமம்'}</em>}</div>
          ))}
        </div>
        <button className="btn" onClick={() => void speak(`${LEARN.concept[lang]}. ${LEARN.summary[lang]}`, lang)}><Icon name="sound" /> {lang === 'en' ? 'Read it to me' : 'படித்துக் காட்டு'}</button>
      </section>
      <section className="card"><span className="eyebrow">{lang === 'en' ? 'Facts' : 'உண்மைகள்'}</span><ul className="facts" lang={lang}>{LEARN.facts.map((f, i) => <li key={i}>{f[lang]}</li>)}</ul></section>
      <p className="small muted" style={{ textAlign: 'center' }}>{CHAPTER.virtual[lang]}</p>
      <div className="sticky-actions"><button className="btn primary big" onClick={() => { stopSpeaking(); navigate(`/chapter/${LIME_CHAPTER}`); }}><Icon name="bolt" /> {lang === 'en' ? 'Continue the chapter' : 'அத்தியாயத்தைத் தொடருங்கள்'}</button></div>
    </main>
  );
}
