// The tutor's voice on the phone itself (no cloud speech): Android's text-to-speech through the Capacitor plugin in the
// app, the Web Speech API in a browser. Tamil needs a Tamil voice on the phone (Google's speech engine has one); without
// it the words are still on screen.
import { TextToSpeech } from '@capacitor-community/text-to-speech';
import { isNative } from './native';

const KEY = 'vl.voice';
export const voiceOn = () => { try { return localStorage.getItem(KEY) !== 'off'; } catch { return true; } };
export const setVoiceOn = (on: boolean) => { try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch { /* ok */ } if (!on) stopSpeaking(); };

/** Markdown and symbols read badly: keep the words. */
const plain = (s: string) => s.replace(/[*_#`>]/g, '').replace(/√/g, ' root ').replace(/±/g, ' plus or minus ').replace(/\s+/g, ' ').trim();

export async function speak(text: string, lang: 'en' | 'ta' = 'en') {
  if (!voiceOn() || !text.trim()) return;
  const words = plain(text);
  try {
    if (isNative) {
      await TextToSpeech.stop().catch(() => {});
      await TextToSpeech.speak({ text: words, lang: lang === 'ta' ? 'ta-IN' : 'en-IN', rate: 1.0 });
    } else if ('speechSynthesis' in window) {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(words);
      u.lang = lang === 'ta' ? 'ta-IN' : 'en-IN';
      speechSynthesis.speak(u);
    }
  } catch (e) { console.warn('[speech]', e); }
}

export function stopSpeaking() {
  if (isNative) void TextToSpeech.stop().catch(() => {});
  else if ('speechSynthesis' in window) speechSynthesis.cancel();
}

/** A short beep (the countdown and the end of a recording), through Web Audio. */
let ctx: AudioContext | null = null;
export function beep(freq = 880, ms = 140) {
  try {
    ctx ??= new AudioContext();
    if (ctx.state !== 'running') void ctx.resume();
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.value = freq; g.gain.setValueAtTime(0.25, ctx.currentTime); g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + ms / 1000);
    o.connect(g).connect(ctx.destination); o.start(); o.stop(ctx.currentTime + ms / 1000);
  } catch { /* no sound */ }
}
