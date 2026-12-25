/**
 * The Android back button (and back gesture) asks the app what "back" means right now.
 * Whatever is on top registers a handler: an open sheet closes, the workout asks before leaving,
 * the onboarding goes one step back. The newest handler wins.
 */
import { useEffect, useRef } from 'react';

type Handler = () => void;
const stack: Handler[] = [];

/** Runs the newest handler. False when nothing wanted the event. */
export function handleBack(): boolean {
  const top = stack[stack.length - 1];
  if (!top) return false;
  top();
  return true;
}

/** While `active`, back runs `fn` instead of leaving the screen. */
export function useBackHandler(active: boolean, fn: Handler): void {
  const latest = useRef(fn);
  latest.current = fn;
  useEffect(() => {
    if (!active) return;
    const handler: Handler = () => latest.current();
    stack.push(handler);
    return () => {
      const i = stack.lastIndexOf(handler);
      if (i !== -1) stack.splice(i, 1);
    };
  }, [active]);
}
