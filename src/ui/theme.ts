/** Turns the look settings into attributes on <html>, and keeps the phone's status bar readable. */
import { useSyncExternalStore } from 'react';
import type { Settings } from '@/engine';
import { setNativeBars } from '../native';

export type Shown = 'light' | 'dark';
/** Read by the inline script in index.html, before the first paint. */
const MIRROR = 'forma:look';
const system = window.matchMedia('(prefers-color-scheme: light)');

const shownTheme = (theme: Settings['theme']): Shown => (theme === 'system' ? (system.matches ? 'light' : 'dark') : theme);

const watchers = new Set<() => void>();
const onScreen = (): Shown => (document.documentElement.dataset.theme === 'light' ? 'light' : 'dark');

/** The theme on screen now. Follows `applyLook`, which alone reads the system setting, so the two cannot disagree. */
export const useShownTheme = (): Shown =>
  useSyncExternalStore((changed) => {
    watchers.add(changed);
    return () => watchers.delete(changed);
  }, onScreen);

let stop: (() => void) | null = null;

export function applyLook(look: Pick<Settings, 'theme' | 'textSize'>, remember: boolean): void {
  const paint = (): void => {
    const shown = shownTheme(look.theme);
    const root = document.documentElement;
    root.dataset.theme = shown;
    root.dataset.text = look.textSize;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', getComputedStyle(root).getPropertyValue('--bg').trim());
    setNativeBars(shown);
    watchers.forEach((tell) => tell());
  };
  stop?.();
  stop = null;
  if (look.theme === 'system') {
    // Also on return to the app: some phones switch at sunset without telling an app in the background.
    system.addEventListener('change', paint);
    document.addEventListener('visibilitychange', paint);
    stop = () => {
      system.removeEventListener('change', paint);
      document.removeEventListener('visibilitychange', paint);
    };
  }
  paint();
  if (!remember) return;
  try {
    localStorage.setItem(MIRROR, JSON.stringify(look));
  } catch {
    // The theme is then applied a moment later, once the save is read.
  }
}
