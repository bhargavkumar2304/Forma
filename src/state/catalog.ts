/** Loads the large food list the first time it is needed. It ships with the app, so this works offline. */
import { useEffect, useState } from 'react';
import { buildCatalog, catalogSteps, type Catalog } from '@/engine';

let loading: Promise<Catalog> | null = null;
let small: Catalog | null = null;
let full: Catalog | null = null;

async function build(): Promise<Catalog> {
  const [indian, table] = await Promise.all([import('../data/indian.txt?raw'), import('../data/foods.txt?raw')]);
  const steps = catalogSteps(indian.default, table.default);
  for (;;) {
    const step = steps.next();
    if (step.done) return (full = step.value);
    // Let taps and typing through between two slices.
    await new Promise((next) => setTimeout(next));
  }
}

function load(): Promise<Catalog> {
  loading ??= build();
  // A failed load may be tried again the next time the sheet opens.
  loading.catch(() => (loading = null));
  return loading;
}

/** The full list, or the hand-checked foods while it loads. */
export function useCatalog(): { catalog: Catalog; ready: boolean } {
  const [, done] = useState(full !== null);
  useEffect(() => {
    let live = true;
    if (!full) load().then(() => live && done(true), () => undefined);
    return () => {
      live = false;
    };
  }, []);
  return { catalog: full ?? (small ??= buildCatalog()), ready: full !== null };
}
