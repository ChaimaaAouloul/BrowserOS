import { useEffect, useState } from 'react';
import { lang as uiLang } from '@/i18n';
import { useAppData } from '@/os/appdata';

/**
 * Reads text with the voices of the device. Some browsers also offer voices that send the text to a
 * server: those are left out, so nothing leaves the device.
 */
const synth = () => (typeof speechSynthesis === 'undefined' ? null : speechSynthesis);
const localVoices = () => (synth()?.getVoices() ?? []).filter((v) => v.localService);
const short = (lang: string) => lang.slice(0, 2).toLowerCase();

/** The voices arrive a moment after the page opens. */
export function useVoices(): SpeechSynthesisVoice[] {
  const [voices, setVoices] = useState(localVoices);
  useEffect(() => {
    const s = synth();
    const f = () => setVoices(localVoices());
    f();
    s?.addEventListener?.('voiceschanged', f);
    return () => s?.removeEventListener?.('voiceschanged', f);
  }, []);
  return voices;
}
export interface SpeechPrefs {
  rate: number;
  /** The voice chosen for a language, by its address. */
  voices: Record<string, string>;
}
export const useSpeechPrefs = () => useAppData<SpeechPrefs>('speech', { rate: 1, voices: {} });

const COMMON: Record<string, RegExp> = {
  en: /\b(the|and|of|to|in|is|was|that|it|with|for|on|you|he|she)\b/gi,
  fr: /\b(le|la|les|de|des|et|un|une|est|que|qui|dans|pour|il|elle|pas|sur|au)\b/gi,
  es: /\b(el|los|las|de|del|y|un|una|es|que|en|por|para|con|se|no|su)\b/gi,
  de: /\b(der|die|das|und|ist|ein|eine|nicht|mit|zu|den|von|er|sie|es|auf)\b/gi,
  it: /\b(il|lo|gli|di|e|un|una|è|che|per|con|non|si|del|della|sono)\b/gi,
  pt: /\b(o|os|as|de|do|da|e|um|uma|é|que|em|para|com|não|se|ao)\b/gi,
};
/** The language of a text: its letters first, then its most common small words. */
export function guessLang(text: string): string {
  const t = text.slice(0, 4000);
  const letters = /\p{L}/u.exec(t) ? t : '';
  const share = (re: RegExp) =>
    (letters.match(re)?.length ?? 0) / Math.max(1, letters.match(/\p{L}/gu)?.length ?? 1);
  if (share(/[\u0600-\u06ff]/g) > 0.4) return 'ar';
  if (share(/[\u0590-\u05ff]/g) > 0.4) return 'he';
  if (share(/[\u0400-\u04ff]/g) > 0.4) return 'ru';
  if (share(/[\u0370-\u03ff]/g) > 0.4) return 'el';
  if (share(/[\u3040-\u30ff]/g) > 0.1) return 'ja';
  if (share(/[\uac00-\ud7af]/g) > 0.4) return 'ko';
  if (share(/[\u4e00-\u9fff]/g) > 0.4) return 'zh';
  let best = uiLang === 'ar' ? 'en' : (uiLang as string);
  let top = 1;
  for (const [l, re] of Object.entries(COMMON)) {
    const n = t.match(re)?.length ?? 0;
    if (n > top) [best, top] = [l, n];
  }
  return best;
}

/** Sentences of a length every browser reads to the end: Chrome falls silent after a quarter of a minute. */
export function sentences(text: string, max = 180): string[] {
  const out: string[] = [];
  for (const s of text.replace(/\s+/g, ' ').match(/[^.!?…؟。！？]+[.!?…؟。！？]*["”»')\]]*\s*/g) ?? []) {
    let rest = s.trim();
    while (rest.length > max) {
      const cut = Math.max(
        rest.lastIndexOf(', ', max),
        rest.lastIndexOf('، ', max),
        rest.lastIndexOf('; ', max),
      );
      const at = cut > 40 ? cut + 1 : rest.lastIndexOf(' ', max) > 0 ? rest.lastIndexOf(' ', max) : max;
      out.push(rest.slice(0, at).trim());
      rest = rest.slice(at).trim();
    }
    if (rest) out.push(rest);
  }
  return out;
}

export const voiceFor = (lang: string, prefs?: SpeechPrefs): SpeechSynthesisVoice | null => {
  const fit = localVoices().filter((v) => short(v.lang) === short(lang));
  return (
    fit.find((v) => v.voiceURI === prefs?.voices[short(lang)]) ?? fit.find((v) => v.default) ?? fit[0] ?? null
  );
};
/** Reads a text; returns what stops it. `done` is not called when it was stopped. */
export function speak(
  text: string,
  voice: SpeechSynthesisVoice,
  rate: number,
  done?: () => void,
): () => void {
  const s = synth()!;
  s.cancel();
  let over = false;
  const parts = sentences(text);
  const next = () => {
    if (over) return;
    const part = parts.shift();
    if (part === undefined) {
      over = true;
      return done?.();
    }
    const u = new SpeechSynthesisUtterance(part);
    u.voice = voice;
    u.lang = voice.lang;
    u.rate = rate;
    u.onend = next;
    u.onerror = (e) => {
      if (e.error !== 'interrupted' && e.error !== 'canceled') next();
    };
    // Kept on the function: browsers may forget an utterance nobody holds, and its end never comes.
    speak.now = u;
    s.speak(u);
  };
  next();
  return () => {
    if (over) return;
    over = true;
    s.cancel();
  };
}
speak.now = null as SpeechSynthesisUtterance | null;
