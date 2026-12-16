// Speaking instead of typing: Android's own speech recogniser (on the phone, no key) through the Capacitor plugin, or
// the browser's Web Speech API where there is one. listen() resolves with what was heard.
import { Capacitor } from '@capacitor/core';
import { SpeechRecognition } from '@capacitor-community/speech-recognition';
import type { Lang } from './prefs';

const WebSR: any = typeof window !== 'undefined' ? (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition : null;

export async function canListen(): Promise<boolean> {
  if (Capacitor.isNativePlatform()) { try { return (await SpeechRecognition.available()).available; } catch { return false; } }
  return !!WebSR;
}

let stopNow: (() => void) | null = null;
/** Listen until the student stops speaking (or stopListening()). onPartial shows the words as they come. */
export async function listen(lang: Lang, onPartial: (t: string) => void): Promise<string> {
  const code = lang === 'ta' ? 'ta-IN' : 'en-IN';
  if (Capacitor.isNativePlatform()) {
    const perm = await SpeechRecognition.checkPermissions().catch(() => null);
    if (perm?.speechRecognition !== 'granted') { const r = await SpeechRecognition.requestPermissions(); if (r.speechRecognition !== 'granted') throw new Error('Microphone permission is needed to listen.'); }
    let heard = '';
    await SpeechRecognition.removeAllListeners();
    // with partial results on, start() returns at once on Android; the words arrive as partialResults, and
    // listeningState says when the phone has stopped listening (the student paused, or stopListening())
    let ended!: () => void;
    const stopped = new Promise<void>((res) => { ended = res; });
    await SpeechRecognition.addListener('partialResults', (d) => { heard = d.matches?.[0] ?? heard; onPartial(heard); });
    await SpeechRecognition.addListener('listeningState', (d) => { if (d.status === 'stopped') ended(); });
    stopNow = () => { void SpeechRecognition.stop(); };
    try {
      const r = await SpeechRecognition.start({ language: code, maxResults: 1, partialResults: true, popup: false });
      if (r?.matches?.[0]) heard = r.matches[0];
      else await Promise.race([stopped, new Promise((res) => setTimeout(res, 12000))]);
      return heard.trim();
    } finally {
      await SpeechRecognition.removeAllListeners(); stopNow = null;
    }
  }
  if (!WebSR) throw new Error('Voice input is not available here: please type.');
  return new Promise((resolve, reject) => {
    const r = new WebSR(); r.lang = code; r.interimResults = true; r.maxAlternatives = 1;
    let text = '';
    r.onresult = (e: any) => { text = Array.from(e.results).map((x: any) => x[0].transcript).join(' '); onPartial(text); };
    r.onerror = (e: any) => reject(new Error(e.error === 'not-allowed' ? 'Microphone permission is needed to listen.' : 'I could not hear that. Try again or type.'));
    r.onend = () => { stopNow = null; resolve(text.trim()); };
    stopNow = () => r.stop();
    r.start();
  });
}
export function stopListening() { stopNow?.(); }
