import { expect, type Page } from '@playwright/test';

/** Fails the test on any uncaught error or console error. */
export function watch(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on(
    'console',
    (m) =>
      m.type() === 'error' &&
      // Safari notes a viewport hint it does not know; harmless.
      !m.text().includes('interactive-widget') &&
      errors.push(m.text()),
  );
  return errors;
}
// Opening the storage can take half a minute on a busy hard disk, in Firefox above all.
const READY = process.env.BROWSERS ? 60_000 : 20_000;
export async function start(page: Page, settings: Record<string, unknown> = {}) {
  await page.addInitScript((s) => {
    if (!localStorage.getItem('browseros.settings'))
      localStorage.setItem(
        'browseros.settings',
        JSON.stringify({ onboarded: true, motion: 'reduced', ...s }),
      );
  }, settings);
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'true', { timeout: READY });
}
export async function open(page: Page, name: string) {
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'true', { timeout: READY });
  await page.keyboard.press('Control+k');
  await page.locator('[aria-controls=search-results]').fill(name);
  // Results follow the typing a moment later: wait for the right one before clicking.
  const hit = page.getByRole('listbox', { name: 'Results' }).getByRole('option').first();
  await expect(hit).toContainText(new RegExp(name, 'i'));
  await hit.click();
}
export const win = (page: Page, app: string) => page.locator(`.win[data-app="${app}"]`).last();
/** Test browsers have no voices: this one says every sentence at once and remembers it. */
export async function withVoice(page: Page) {
  await page.addInitScript(() => {
    const said: string[] = [];
    const voices = [
      { voiceURI: 'far', name: 'Far', lang: 'en-GB', localService: false, default: true },
      { voiceURI: 'near', name: 'Near', lang: 'en-US', localService: true, default: false },
    ];
    class Utterance {
      voice: { voiceURI: string } | null = null;
      onend: (() => void) | null = null;
      constructor(public text: string) {}
    }
    let timer = 0;
    const synth = {
      getVoices: () => voices,
      addEventListener() {},
      removeEventListener() {},
      cancel: () => clearTimeout(timer),
      speak(u: Utterance) {
        said.push(`${u.voice?.voiceURI}: ${u.text}`);
        timer = window.setTimeout(() => u.onend?.(), 25);
      },
    };
    Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true });
    Object.defineProperty(window, 'SpeechSynthesisUtterance', { value: Utterance, configurable: true });
    Object.assign(window, { said });
  });
  return () => page.evaluate(() => (window as unknown as { said: string[] }).said);
}
