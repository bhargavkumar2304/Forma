/** Small audio and haptic cues. All of them fail silently where the browser says no. */
let ctx: AudioContext | null = null;

export function beep(kind: 'tick' | 'done' = 'done'): void {
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
    const notes = kind === 'done' ? [880, 1320] : [660];
    notes.forEach((freq, i) => {
      if (!ctx) return;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const at = ctx.currentTime + i * 0.16;
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(0.18, at + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.22);
      osc.connect(gain).connect(ctx.destination);
      osc.start(at);
      osc.stop(at + 0.25);
    });
  } catch {
    // no audio
  }
}

export function buzz(pattern: number | number[] = 30): void {
  try {
    navigator.vibrate?.(pattern);
  } catch {
    // no haptics
  }
}

/** Keeps the screen on while `active` is true, where the browser supports it. Returns a release function. */
export function keepAwake(): () => void {
  let lock: { release: () => Promise<void> } | null = null;
  let released = false;
  const request = (): void => {
    const wl = (navigator as Navigator & { wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> } }).wakeLock;
    if (!wl || released || document.visibilityState !== 'visible') return;
    wl.request('screen').then(
      (l) => {
        if (released) void l.release();
        else lock = l;
      },
      () => undefined,
    );
  };
  request();
  document.addEventListener('visibilitychange', request);
  return () => {
    released = true;
    document.removeEventListener('visibilitychange', request);
    void lock?.release().catch(() => undefined);
  };
}
