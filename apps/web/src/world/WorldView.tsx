// Show & Learn: learn from the real world. The camera opens; the student shows something and asks (typing or speaking)
// what they want to learn. The question goes away, the frame freezes under a scanning animation while the object is
// recognised (instantly when they name it, else a fast Gemini call on the server) and the AR lab is put together;
// the lab itself is built into the app, so it is ready in under two seconds. Round 1's built lab: the electric fan.
import { useEffect, useRef, useState } from 'react';
import { Icon } from '../components/Icon';
import { navigate } from '../lib/nav';
import { getLanguage, setLanguage, type Lang } from '../lib/prefs';
import { speak, stopSpeaking } from '../lib/speech';
import { tap, success, warn } from '../lib/haptics';
import { canListen, listen, stopListening } from '../lib/listen';
import { identifyObject } from '../lib/api';
import type { FanAr, FanPart, FanState, MotorType } from '../ar/fanScene';
import { FAN, FAN_TABS, PART_INFO, type FanTab } from './fanLessons';
import { GUIDE } from './fanGuide';

const FAN_WORDS = /\b(fans?|pankh?a|ceiling fan|table fan|exhaust)\b|மின்விசிறி|விசிறி|पंखा/i;
// the lab's code starts loading the moment this screen opens, so it is ready before the question is
const fanModule = () => import('../ar/fanScene');

type Phase = 'ask' | 'scan' | 'lab' | 'unknown';

export function WorldView() {
  const [lang, setLang] = useState<Lang>(getLanguage());
  const [phase, setPhase] = useState<Phase>('ask');
  const [text, setText] = useState('');
  const [listening, setListening] = useState(false);
  const [mic, setMic] = useState(false);
  const [camera, setCamera] = useState<boolean | null>(null);
  const [frozen, setFrozen] = useState<string | null>(null);
  const [scanMsg, setScanMsg] = useState('');
  const [found, setFound] = useState<{ object: string; topic: string } | null>(null);
  const [err, setErr] = useState('');
  const stage = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const fan = useRef<FanAr | null>(null);
  const [fanReady, setFanReady] = useState(false);

  // recognise ahead: a frame goes to the server while the student is still asking, and the lab is built (hidden)
  const early = useRef<{ at: number; p: Promise<{ object: string; lab: 'fan' | 'none'; topic: string }>; seen?: boolean } | null>(null);
  function lookAhead() {
    // again if the last look is old, or saw nothing (the camera may still have been adjusting)
    const e = early.current;
    if (e && performance.now() - e.at < 6000 && e.seen !== false) return;
    const entry: NonNullable<typeof early.current> = { at: performance.now(), p: null as any };
    entry.p = snapshot().then((shot) => (shot ? identifyObject('', shot) : Promise.reject(new Error('no frame'))))
      .then((r) => { entry.seen = !!r.object && !/^unknown$/i.test(r.object); return r; })
      .catch(() => { entry.seen = false; return { object: '', lab: 'none' as const, topic: '' }; });
    early.current = entry;
  }
  async function buildLab() {
    if (fan.current || !stage.current) return;
    const mod = await fanModule();
    if (fan.current || !stage.current) return;
    const f = new mod.FanAr(); f.paused = true;
    f.mount(stage.current, video.current); f.setLevel(2);
    fan.current = f; (window as any).__fan = f; // for tests
  }
  useEffect(() => {
    void fanModule();
    void canListen().then(setMic);
    let stream: MediaStream | null = null;
    navigator.mediaDevices?.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } } })
      .then(async (s) => {
        stream = s; if (video.current) { video.current.srcObject = s; await video.current.play().catch(() => {}); } setCamera(true);
        setTimeout(() => void buildLab(), 900); setTimeout(lookAhead, 1800);
      })
      .catch(() => setCamera(false));
    return () => { stream?.getTracks().forEach((t) => t.stop()); fan.current?.dispose(); fan.current = null; stopSpeaking(); stopListening(); };
  }, []);

  /** A small JPEG of the camera frame, made off the main path (no stall while the scan starts). */
  async function snapshot(): Promise<string | null> {
    const v = video.current; if (!v || !v.videoWidth) return null;
    try {
      const w = 320, h = Math.round((v.videoHeight / v.videoWidth) * w);
      const bmp = await createImageBitmap(v, { resizeWidth: w, resizeHeight: h, resizeQuality: 'medium' });
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      c.getContext('2d')!.drawImage(bmp, 0, 0); bmp.close();
      const blob = await new Promise<Blob | null>((res) => c.toBlob(res, 'image/jpeg', 0.62));
      if (!blob) return null;
      return await new Promise<string>((res) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.readAsDataURL(blob); });
    } catch { return null; }
  }

  async function ask(q: string) {
    const question = q.trim();
    if (!question) return;
    tap(); stopListening(); setListening(false); setErr('');
    setPhase('scan');
    const shot = await snapshot();
    setFrozen(shot); setScanMsg(lang === 'ta' ? 'பார்க்கிறேன்…' : 'Looking at it…');
    const t0 = performance.now();
    // what is it? Named in the question: at once. Otherwise the server looks (but never longer than 2.6 s).
    const said = FAN_WORDS.test(question);
    const ac = new AbortController(); const timer = setTimeout(() => ac.abort(), 4000);
    const slow = setTimeout(() => setScanMsg(lang === 'ta' ? 'கிட்டத்தட்ட முடிந்தது…' : 'Almost there…'), 2000);
    const live = identifyObject(question, shot, ac.signal).catch(() => ({ object: '', lab: 'none' as const, topic: '' }));
    // the live answer if it comes quickly (it names the object fast); else the look-ahead's, if it saw something
    const ahead = early.current && performance.now() - early.current.at < 15000 ? early.current.p : null;
    const guess = said ? Promise.resolve({ object: 'fan', lab: 'fan' as const, topic: question })
      : !ahead ? live
      : Promise.race([live, new Promise<null>((res) => setTimeout(() => res(null), 600))]).then(async (r) => {
          if (r && r.object) return r;
          const a = await Promise.race([ahead, new Promise<null>((res) => setTimeout(() => res(null), 50))]);
          return a && a.object && !/^unknown$/i.test(a.object) ? a : (r ?? live);
        });
    const [r, mod] = await Promise.all([guess, fanModule(), new Promise((res) => setTimeout(res, 700))]);
    clearTimeout(timer); clearTimeout(slow);
    if (r.lab !== 'fan') { setFound({ object: /^unknown$/i.test(r.object) ? '' : r.object, topic: r.topic }); setPhase('unknown'); return; }
    setScanMsg(lang === 'ta' ? 'இது ஒரு ஃபேன்! AR ஆய்வகத்தை உருவாக்குகிறேன்…' : "It's a fan! Building your ceiling-fan AR lab…");
    // build the lab now, hidden, under the animation; reveal it when it has drawn
    void mod;
    await buildLab();
    if (fan.current) { fan.current.paused = false; setFanReady(true); }
    await new Promise((res) => setTimeout(res, Math.max(220, 1300 - (performance.now() - t0))));
    success();
    setPhase('lab');
    setTimeout(() => setFrozen(null), 350);
  }

  async function talk() {
    if (listening) { stopListening(); return; }
    setErr(''); setListening(true); tap(); lookAhead();
    try { const heard = await listen(lang, setText); setListening(false); if (heard) { setText(heard); void ask(heard); } }
    catch (e: any) { setListening(false); setErr(String(e?.message || e)); }
  }

  function tryFan() { setText(lang === 'ta' ? 'சீலிங் ஃபேன் எப்படி வேலை செய்கிறது?' : 'How does a ceiling fan work?'); void ask('How does a ceiling fan work?'); }

  return (
    <section className={`world phase-${phase}`}>
      <div ref={stage} className={`ar-stage world-stage ${fanReady && phase === 'lab' ? 'lab-on' : ''}`}>
        <video ref={video} className="ar-video" playsInline muted autoPlay />
        {camera === false && <p className="ar-note small">Camera not available: the lab still works.</p>}
      </div>
      {frozen && <img className="world-freeze" src={frozen} alt="" />}

      <header className="world-top">
        <button className="icon-btn" onClick={() => { stopSpeaking(); navigate('/'); }} aria-label="Back"><Icon name="back" /></button>
        <span className="world-title">{phase === 'lab' ? (lang === 'ta' ? 'சீலிங் ஃபேன் · AR ஆய்வகம்' : 'Ceiling fan · AR lab') : (lang === 'ta' ? 'காட்டிக் கற்றுக்கொள்' : 'Show & Learn')}</span>
        <button className="lang-btn" onClick={() => { const l = lang === 'en' ? 'ta' : 'en'; setLanguage(l); setLang(l); }}>{lang === 'en' ? 'தமிழ்' : 'EN'}</button>
      </header>

      {phase === 'ask' && (
        <>
          <div className="world-hint"><span>{lang === 'ta' ? 'ஏதாவது ஒன்றைக் காட்டுங்கள்' : 'Point at anything around you'}</span></div>
          <div className="world-frame" aria-hidden="true" />
          <form className="world-ask" onSubmit={(e) => { e.preventDefault(); void ask(text); }}>
            {err && <p className="world-err">{err}</p>}
            <div className="world-chips">
              <button type="button" onClick={tryFan}>🌀 {lang === 'ta' ? 'இந்த ஃபேன் எப்படி சுழல்கிறது?' : 'How does this ceiling fan work?'}</button>
            </div>
            <div className="world-input">
              <input value={text} onFocus={lookAhead} onChange={(e) => setText(e.target.value)} placeholder={listening ? (lang === 'ta' ? 'கேட்கிறேன்…' : 'Listening…') : (lang === 'ta' ? 'என்ன கற்க விரும்புகிறீர்கள்?' : 'What do you want to learn about it?')} enterKeyHint="go" />
              {mic && <button type="button" className={`world-mic ${listening ? 'on' : ''}`} onClick={() => void talk()} aria-label={listening ? 'Stop listening' : 'Speak'}><Icon name="mic" /></button>}
              <button type="submit" className="world-send" disabled={!text.trim()} aria-label="Ask"><Icon name="next" /></button>
            </div>
          </form>
        </>
      )}

      {phase === 'scan' && (
        <div className="world-scan" role="status">
          <div className="scan-line" />
          <div className="scan-corners" />
          <div className="scan-msg"><span className="scan-dot" />{scanMsg}</div>
        </div>
      )}

      {phase === 'unknown' && (
        <div className="world-unknown card">
          <span className="eyebrow">{lang === 'ta' ? 'கண்டுபிடித்தேன்' : 'I can see it'}</span>
          <h2>{found?.object ? (lang === 'ta' ? `இது: ${found.object}` : `That looks like: ${found.object}`) : (lang === 'ta' ? 'இதை என்னால் அடையாளம் காண முடியவில்லை' : 'I could not recognise that')}</h2>
          <p>{lang === 'ta' ? 'இதற்கான AR ஆய்வகம் விரைவில் வருகிறது. இப்போது சீலிங் ஃபேன் ஆய்வகம் தயாராக உள்ளது.' : `An AR lab for ${found?.object || 'this'}${found?.topic ? ` (${found.topic})` : ''} is coming soon. The ceiling fan lab is ready now.`}</p>
          <div className="row"><button className="btn" onClick={() => { setPhase('ask'); setFrozen(null); }}>{lang === 'ta' ? 'மீண்டும் கேள்' : 'Ask again'}</button><button className="btn primary" onClick={tryFan}>🌀 {lang === 'ta' ? 'விசிறி ஆய்வகம்' : 'Fan lab'}</button></div>
        </div>
      )}

      {phase === 'lab' && fan.current && <FanLab fan={fan.current} lang={lang} />}
    </section>
  );
}

const PART_KEY = (p: string) => (p.startsWith('blade-') ? 'blade' : p);

/** The fan lab's controls: kept small. A status line, three round tools, and one bottom card that opens only when asked. */
function FanLab({ fan, lang }: { fan: FanAr; lang: Lang }) {
  const L = (en: string, ta: string) => (lang === 'ta' ? ta : en);
  const [st, setSt] = useState<FanState | null>(null);
  const [level, setLevel] = useState(3);
  const [sheet, setSheet] = useState<'min' | 'learn' | 'eng'>('min');
  const [tab, setTab] = useState<FanTab>('parts');
  const [pitch, setPitch] = useState(12);
  const [blades, setBlades] = useState(3);
  const [sweep, setSweep] = useState(1200);
  const [winter, setWinter] = useState(false);
  const [motor, setMotor] = useState<MotorType>('induction');
  const [xray, setXray] = useState(false);
  const [workshop, setWorkshop] = useState(false);
  const [real, setReal] = useState(false);
  const [hours, setHours] = useState(10);
  const [part, setPart] = useState<{ id: string; out: boolean } | null>(null);
  const [pointing, setPointing] = useState('');
  const [gest, setGest] = useState('');
  const [sawHand, setSawHand] = useState(false);
  const [msg, setMsg] = useState('');
  const [hand, setHand] = useState<'loading' | 'ready' | 'seen' | 'pinch' | 'off' | 'unavailable'>('loading');
  const [touched, setTouched] = useState(false);
  const [g, setG] = useState(-1);
  const [why, setWhy] = useState<string | null>(null);
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fan.setLevel(3);
    fan.onState = setSt;
    fan.onPart = (p, out) => { tap(); setPart({ id: p, out }); setMsg(''); void speak(PART_INFO[PART_KEY(p)]?.[lang] ?? '', lang); };
    fan.onMessage = (m) => { warn(); setMsg(m); void speak(m, 'en'); };
    fan.onHover = (_p, label) => setPointing(label);
    fan.onGesture = (t) => { success(); setGest(t); void speak(t.replace(/^[^A-Za-z]+/, ''), 'en'); };
    fan.onLevel = (l) => setLevel(l);
    fan.onXray = (v) => setXray(v);
    let off = false;
    fan.onHand = (h) => { if (off) return; setHand(!h.present ? 'ready' : h.pinch ? 'pinch' : 'seen'); if (h.present) setSawHand(true); };
    const t = setTimeout(() => void fan.enableHands(true).then((ok) => { if (!off) setHand(ok ? 'ready' : 'unavailable'); }), 900);
    return () => { off = true; clearTimeout(t); };
  }, [fan]); // eslint-disable-line react-hooks/exhaustive-deps
  // keep the fan in the middle of the free space as the card grows and shrinks
  useEffect(() => {
    const el = panel.current; if (!el) return;
    const ro = new ResizeObserver(() => fan.setSpace(118, el.getBoundingClientRect().height + 16));
    ro.observe(el); return () => ro.disconnect();
  }, [fan]);
  useEffect(() => { if (st?.grabbed) setTouched(true); }, [st?.grabbed]);
  useEffect(() => { if (!msg) return; const t = setTimeout(() => setMsg(''), 4500); return () => clearTimeout(t); }, [msg]);
  useEffect(() => { if (!gest) return; const t = setTimeout(() => setGest(''), 3500); return () => clearTimeout(t); }, [gest]);
  useEffect(() => { if (sheet === 'learn') { const tx = FAN[tab][lang]; void speak(`${tx.title}. ${tx.idea}`, lang); } }, [tab, sheet, lang]); // eslint-disable-line react-hooks/exhaustive-deps
  // guided lesson
  useEffect(() => {
    if (g < 0 || g >= GUIDE.length) return;
    const step = GUIDE[g]!;
    if (step.tab) setTab(step.tab);
    if (step.workshop && !workshop) toggleWorkshop(true);
    setWhy(null);
    void speak(step.doIt[lang], lang);
  }, [g]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (g < 0 || g >= GUIDE.length || why || !st) return;
    if (GUIDE[g]!.done(st, level)) { success(); const w = GUIDE[g]!.why[lang]; setWhy(w); void speak(w, lang); }
  }, [st, g, why, level]); // eslint-disable-line react-hooks/exhaustive-deps

  const setLvl = (l: number) => { tap(); setLevel(l); fan.setLevel(l); };
  function toggleWorkshop(v: boolean) { setWorkshop(v); fan.setWorkshop(v); if (v) setSheet('min'); else setPart(null); }
  const out = st?.out ?? [];
  const air = st?.airflow ?? 0;
  const feels = 31 - 4.5 * Math.min(1.3, air / 230) * (winter ? 0.15 : 1);
  const units = ((st?.pIn ?? 0) * hours * 30) / 1000;
  const guiding = g >= 0;
  const step = g >= 0 && g < GUIDE.length ? GUIDE[g]! : null;

  // one status line: the most important thing right now
  const status = msg ? { cls: 'warn', text: msg }
    : gest ? { cls: 'hand', text: gest }
    : st?.humming ? { cls: 'hum', text: L('〰 Humming, but it cannot start: the field only pulses. Push the blades!', '〰 ரீங்காரம், தொடங்க முடியவில்லை. இறக்கைகளைத் தள்ளுங்கள்!') }
    : (st?.wobble ?? 0) > 0.15 ? { cls: 'wob', text: L('⚠ Wobbling: the blades are out of balance', '⚠ ஆடுகிறது: இறக்கைகள் சமநிலையில் இல்லை') }
    : workshop && pointing ? { cls: 'hand', text: L(`☝ ${pointing}: pinch to pick it up, or hold still to take it off`, `☝ ${pointing}: கிள்ளி எடுங்கள், அல்லது அசையாமல் வையுங்கள்`) }
    : workshop && part ? { cls: 'tip', text: `${part.out ? L('Taken off', 'கழற்றப்பட்டது') : L('Put back', 'பொருத்தப்பட்டது')}: ${PART_INFO[PART_KEY(part.id)]?.[lang].split(':')[0]}` }
    : hand === 'seen' || hand === 'pinch' ? { cls: 'hand', text: workshop ? L('✋ Point at a part and hold still', '✋ ஒரு பகுதியைச் சுட்டி அசையாமல் வையுங்கள்') : L('✋ Move your finger across the blades', '✋ இறக்கைகளின் குறுக்கே விரலை நகர்த்துங்கள்') }
    : workshop ? { cls: 'tip', text: L('🔧 Drag a part out · drag it back to its glowing ring to fit it · put the rotor on the stator', '🔧 பகுதியை இழுத்து எடுங்கள் · ஒளிரும் வளையத்துக்கு இழுத்துப் பொருத்துங்கள் · ரோட்டரை ஸ்டேட்டர் மேல் வையுங்கள்') }
    : !touched ? { cls: 'tip', text: L('☝ Swipe across the blades, or reach in with your hand', '☝ இறக்கைகளைத் தேயுங்கள், அல்லது கையை நீட்டுங்கள்') }
    : null;

  return (
    <>
      <div className="fan-topcol">
      {status && <div className={`fan-line ${status.cls}`} role="status">{status.text}</div>}
      {sawHand && hand !== 'off' && <div className="gesture-key" aria-label="Hand gestures"><span>🖐 {L('hold: stop', 'நிறுத்து')}</span><span>🖐↕ {L('speed', 'வேகம்')}</span><span>✊ X-ray</span><span>🤏 {L('grab', 'பிடி')}</span><span>☝ {L('point', 'சுட்டு')}</span></div>}
      </div>
      <div className="fan-side">
        <button className={`round-tool ${workshop ? 'on' : ''}`} onClick={() => { tap(); toggleWorkshop(!workshop); }} aria-label="Workshop">🔧<small>{L('Parts', 'பகுதி')}</small></button>
        <button className={`round-tool ${xray ? 'on' : ''}`} onClick={() => { tap(); const v = !xray; setXray(v); fan.setXray(v); }} aria-label="X-ray">👁<small>X-ray</small></button>
        <button className={`round-tool ${hand !== 'off' && hand !== 'unavailable' && hand !== 'loading' ? 'on' : ''}`} disabled={hand === 'loading' || hand === 'unavailable'} onClick={() => { tap(); const on = hand === 'off'; void fan.enableHands(on); setHand(on ? 'ready' : 'off'); }} aria-label="Hand control">✋<small>{L('Hand', 'கை')}</small></button>
      </div>

      <div ref={panel} className={`fan-sheet ${sheet}`}>
        <div className="speed-chips" role="group" aria-label="Regulator">
          {[0, 1, 2, 3, 4, 5].map((l) => <button key={l} className={level === l ? 'on' : ''} onClick={() => setLvl(l)}>{l === 0 ? L('Off', 'அணை') : l}</button>)}
        </div>
        <button className="fan-nums" onClick={() => { tap(); setSheet(sheet === 'eng' ? 'min' : 'eng'); }} aria-label="Engineer view">
          <span><b>{Math.round(st?.rpm ?? 0)}</b> rpm</span><span><b>{Math.round(air)}</b> m³/min</span><span><b>{Math.round(st?.pIn ?? 0)}</b> W</span><span className="more">{sheet === 'eng' ? '⌄' : '⌃'}</span>
        </button>
        {sheet === 'eng' && st && (
          <div className="eng-grid">
            {[['Voltage', `${Math.round(st.volts)} V`], ['Current', `${st.current.toFixed(2)} A`], ['Torque', `${st.torque.toFixed(2)} N·m`], ['Slip', `${Math.round(st.slip * 100)}%`],
              ['Field', `${Math.round(st.fieldRpm)} rpm`], ['Efficiency', `${Math.round(st.efficiency * 100)}%`], ['Thrust', `${st.lift.toFixed(1)} N`], ['Tip speed', `${Math.round(st.tipKmh)} km/h`]].map(([k, v]) => <span key={k}><small>{k}</small><b>{v}</b></span>)}
          </div>
        )}

        {step ? (
          <div className={`guide-step ${why ? 'ok' : ''}`}>
            <div className="guide-head"><span className="eyebrow">{L('Step', 'படி')} {g + 1}/{GUIDE.length}</span><div className="guide-dots">{GUIDE.map((_, i) => <span key={i} className={i < g ? 'done' : i === g ? 'on' : ''} />)}</div><button className="link" onClick={() => { setG(-1); setWhy(null); }}>✕</button></div>
            <p className="guide-do">{why ? '✓ ' : ''}{step.doIt[lang]}</p>
            {why && <p className="guide-why">{why}</p>}
            {step.tab === 'motor' && !why && <button className="btn wide" onClick={() => { tap(); fan.kick(winter ? -6 : 6); }}>{L('Push the blades', 'இறக்கைகளைத் தள்ளு')}</button>}
            {step.tab === 'blades' && !why && <label className="mini-range">{L('Blade pitch', 'சாய்வு')} {pitch}°<input type="range" min={0} max={35} value={pitch} onChange={(e) => { const v = Number(e.target.value); setPitch(v); fan.setPitch(v); }} /></label>}
            {step.tab === 'energy' && !why && <div className="seg small"><button className={motor === 'induction' ? 'on' : ''} onClick={() => { setMotor('induction'); fan.setMotor('induction'); }}>{L('Ordinary', 'சாதாரண')}</button><button className={motor === 'bldc' ? 'on' : ''} onClick={() => { setMotor('bldc'); fan.setMotor('bldc'); }}>BLDC</button></div>}
            {why ? <button className="btn primary wide" onClick={() => { tap(); setG(g + 1); }}>{L('Next step', 'அடுத்த படி')} ›</button> : <button className="link" onClick={() => setG(g + 1)}>{L('Skip', 'தவிர்')}</button>}
          </div>
        ) : workshop ? (
          <div className="sheet-row">
            {part && <p className="part-note">{PART_INFO[PART_KEY(part.id)]?.[lang]}</p>}
            <div className="row">
              <button className="btn" onClick={() => { tap(); setLvl(0); setTimeout(() => fan.takeAllApart(), 900); }}>{L('Take all apart', 'அனைத்தும் பிரி')}</button>
              <button className="btn" disabled={!out.length} onClick={() => { tap(); fan.reassemble(); }}>{L('Put back', 'பொருத்து')}</button>
              <button className="btn primary" onClick={() => { tap(); toggleWorkshop(false); }}>{L('Done', 'முடிந்தது')}</button>
            </div>
          </div>
        ) : guiding ? (
          <div className="guide-step ok"><p className="guide-do">🎉 {L('Lesson complete! You found out why a ceiling fan starts, spins, balances and saves power.', 'பாடம் முடிந்தது!')}</p><button className="btn wide" onClick={() => { fan.reassemble(); setG(-1); }}>{L('Free play', 'சுதந்திர விளையாட்டு')}</button></div>
        ) : sheet === 'learn' ? (
          <div className="learn">
            <div className="learn-head">
              <nav className="explore-tabs fan-tabs" aria-label="Ideas">{FAN_TABS.map((t) => <button key={t} className={tab === t ? 'on' : ''} onClick={() => { tap(); setTab(t); }}>{FAN[t][lang].title.split(':')[0]}</button>)}</nav>
              <button className="icon-btn small" onClick={() => setSheet('min')} aria-label="Close">⌄</button>
            </div>
            <div className="learn-body" key={tab} lang={lang}>
              <p className="fan-idea">{FAN[tab][lang].idea}</p>
              {tab === 'blades' && <>
                <label className="mini-range">{L('Pitch', 'சாய்வு')} {pitch}°<input type="range" min={0} max={35} value={pitch} onChange={(e) => { const v = Number(e.target.value); setPitch(v); fan.setPitch(v); }} /></label>
                <label className="mini-range">{L('Sweep', 'அகலம்')} {sweep} mm<input type="range" min={900} max={1400} step={50} value={sweep} onChange={(e) => { const v = Number(e.target.value); setSweep(v); fan.setSweep(v); }} /></label>
                <div className="seg small">{[3, 4, 5].map((n) => <button key={n} className={blades === n ? 'on' : ''} onClick={() => { setBlades(n); fan.setBlades(n); }}>{n} {L('blades', 'இறக்கை')}</button>)}</div>
              </>}
              {tab === 'motor' && <div className="row"><button className="btn" onClick={() => { tap(); if (!workshop) fan.setWorkshop(false); fan.toggle('capacitor'); }}>{out.includes('capacitor') ? L('Refit capacitor', 'கெப்பாசிட்டர் பொருத்து') : L('Remove capacitor', 'கெப்பாசிட்டர் எடு')}</button><button className="btn" onClick={() => fan.kick(winter ? -6 : 6)}>{L('Push', 'தள்ளு')}</button></div>}
              {tab === 'motion' && <label className="toggle"><span>{L('Real speed (stroboscope)', 'உண்மை வேகம்')}</span><input type="checkbox" checked={real} onChange={(e) => { setReal(e.target.checked); fan.setRealSpeed(e.target.checked); }} /></label>}
              {tab === 'balance' && <div className="wobble-meter"><span>{L('Wobble', 'ஆட்டம்')}</span><i><b style={{ width: `${Math.round(Math.min(1, st?.wobble ?? 0) * 100)}%` }} /></i></div>}
              {tab === 'air' && <><div className="seg small"><button className={!winter ? 'on' : ''} onClick={() => { setWinter(false); fan.setReverse(false); }}>☀ {L('Summer', 'கோடை')}</button><button className={winter ? 'on' : ''} onClick={() => { setWinter(true); fan.setReverse(true); setLvl(1); }}>❄ {L('Winter', 'குளிர்')}</button></div><p className="small">{L('Air', 'காற்று')} 31.0 °C · {L('feels like', 'உணர்வு')} <b>{feels.toFixed(1)} °C</b></p></>}
              {tab === 'energy' && <><div className="seg small"><button className={motor === 'induction' ? 'on' : ''} onClick={() => { setMotor('induction'); fan.setMotor('induction'); }}>{L('Ordinary', 'சாதாரண')}</button><button className={motor === 'bldc' ? 'on' : ''} onClick={() => { setMotor('bldc'); fan.setMotor('bldc'); }}>BLDC</button></div>
                <label className="mini-range">{hours} {L('h a day', 'மணி/நாள்')}<input type="range" min={1} max={24} value={hours} onChange={(e) => setHours(Number(e.target.value))} /></label>
                <p className="small"><b>{units.toFixed(1)}</b> {L('units a month', 'யூனிட்/மாதம்')} ≈ <b>₹{Math.round(units * 7)}</b></p></>}
              <details className="deeper"><summary>{L('Go deeper', 'மேலும்')}</summary><p className="fan-idea">{FAN[tab][lang].more}</p></details>
              <p className="try-line">👉 {FAN[tab][lang].tryIt}</p>
            </div>
          </div>
        ) : (
          <div className="row sheet-actions">
            <button className="btn primary" onClick={() => { tap(); setLvl(0); setG(0); }}>▶ {L('Guided lesson', 'வழிகாட்டும் பாடம்')}</button>
            <button className="btn" onClick={() => { tap(); setSheet('learn'); }}>📖 {L('Learn', 'கற்க')}</button>
          </div>
        )}
      </div>
    </>
  );
}
