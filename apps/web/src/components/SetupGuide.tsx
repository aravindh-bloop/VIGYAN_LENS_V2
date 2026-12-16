// Set up the pendulum, step by step, taught in AR over the camera (ar/guide.ts). Each step is read aloud; the length
// step lets the student pick the length and see its period; the angle step lets them feel a small angle by tilting the
// phone. At the end, the measurement is hands-free.
import { useEffect, useRef, useState } from 'react';
import type { SetupGuideScene, GuideStep } from '../ar/guide';
import { Icon } from './Icon';
import { speak, stopSpeaking } from '../lib/speech';
import { tap, success } from '../lib/haptics';
import { formulaPeriod } from '../physics/fit';

type StepText = { title: string; say: string; ta: string };
const STEPS: StepText[] = [
  { title: 'Make a pouch', say: 'Put your phone in a small cloth pouch or bag. Tie the string to it at two points, like a V, so it cannot spin.', ta: 'உங்கள் தொலைபேசியை ஒரு சிறிய பையில் வைத்து, இரண்டு இடங்களில் நூலைக் கட்டுங்கள். அது சுழலாது.' },
  { title: 'Measure the length', say: 'Measure the string from the top knot to the middle of the phone. Start with 30 centimetres.', ta: 'மேல் முடிச்சிலிருந்து தொலைபேசியின் நடுப்பகுதி வரை நூலை அளவிடுங்கள். 30 சென்டிமீட்டரில் தொடங்குங்கள்.' },
  { title: 'Hang it up', say: 'Tie the top of the string to something that does not move: a broom handle across two chairs works well.', ta: 'நூலின் மேல் முனையை அசையாத ஒன்றில் கட்டுங்கள்: இரண்டு நாற்காலிகளின் மேல் வைத்த துடைப்பக் குச்சி நன்றாக வேலை செய்யும்.' },
  { title: 'Only a small swing', say: 'Pull it only a little to the side, less than 15 degrees, about a hand width. Tilt your phone now to feel 15 degrees.', ta: 'சிறிது மட்டும் இழுங்கள், 15 டிகிரிக்கு குறைவாக, ஒரு கை அகலம். 15 டிகிரியை உணர உங்கள் தொலைபேசியை இப்போது சாய்க்கவும்.' },
  { title: 'Hands-free', say: 'When you tap Start, hang me up. I will tell you when I am still. Then pull me a hand width and let go. I start measuring by myself.', ta: 'தொடங்கு என்பதைத் தட்டியதும், என்னைத் தொங்கவிடுங்கள். நான் அசையாமல் இருக்கும்போது சொல்வேன். பிறகு ஒரு கை அகலம் இழுத்து விடுங்கள். நானே அளவிடத் தொடங்குவேன்.' },
];
const LENGTHS = [20, 30, 60];

export function SetupGuide({ language, lengthCm, onLength, onDone, onClose }: { language: 'en' | 'ta'; lengthCm: number; onLength: (cm: number) => void; onDone: () => void; onClose: () => void }) {
  const el = useRef<HTMLDivElement>(null);
  const scene = useRef<SetupGuideScene | null>(null);
  const [step, setStep] = useState<GuideStep>(0);
  const [tilt, setTilt] = useState(0);
  const [camera, setCamera] = useState<boolean | null>(null);
  useEffect(() => {
    let off = false;
    void import('../ar/guide').then(async ({ SetupGuideScene }) => {
      if (off || !el.current) return;
      const s = new SetupGuideScene();
      scene.current = s;
      s.onTilt = (d) => setTilt(d);
      const r = await s.mount(el.current);
      if (off) { s.dispose(); return; }
      s.setLength(lengthCm); s.setStep(0); setCamera(r.camera);
    });
    return () => { off = true; scene.current?.dispose(); scene.current = null; stopSpeaking(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { scene.current?.setStep(step); const t = STEPS[step]!; void speak(language === 'ta' ? t.ta : t.say, language); }, [step, language, camera]);
  useEffect(() => { scene.current?.setLength(lengthCm); }, [lengthCm]);
  const t = STEPS[step]!;
  const deg = Math.round(Math.abs(tilt));
  const go = (d: 1 | -1) => { tap(); const n = step + d; if (n > 4) { success(); onDone(); } else if (n >= 0) setStep(n as GuideStep); };
  return (
    <section className="guide-view">
      <div ref={el} className="ar-stage" />
      <header className="guide-top">
        <button className="glass-icon" onClick={onClose} aria-label="Close"><Icon name="close" /></button>
        <div className="guide-dots">{STEPS.map((_, i) => <span key={i} className={i < step ? 'done' : i === step ? 'on' : ''} />)}</div>
        <span className="guide-ar-badge">AR</span>
      </header>
      {camera === false && <p className="ar-note small">Camera not available: showing the model only.</p>}
      <div className="guide-card">
        <span className="eyebrow">Step {step + 1} of {STEPS.length}</span>
        <h2>{t.title}</h2>
        <p lang={language}>{language === 'ta' ? t.ta : t.say}</p>
        {step === 1 && (
          <div className="seg length-seg">
            {LENGTHS.map((l) => <button key={l} className={lengthCm === l ? 'on' : ''} onClick={() => { tap(); onLength(l); }}>{l} cm<small>T ≈ {formulaPeriod(l).toFixed(2)} s</small></button>)}
          </div>
        )}
        {step === 3 && <div className={`tilt-meter ${deg <= 15 ? 'ok' : 'bad'}`}><b>{deg}°</b><span>{deg <= 15 ? 'A small swing: perfect' : 'Too wide: swing less'}</span></div>}
        <div className="row">
          <button className="btn" onClick={() => go(-1)} disabled={step === 0}><Icon name="back" /> Back</button>
          <button className="btn primary" onClick={() => go(1)}>{step === 4 ? 'Got it: start' : 'Done'} <Icon name="next" /></button>
        </div>
      </div>
    </section>
  );
}
