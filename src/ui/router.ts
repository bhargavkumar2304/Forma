import { useSyncExternalStore } from 'react';

export interface Route {
  /** First path segment: 'today', 'plan', 'exercise'… */
  name: string;
  /** Remaining segments. */
  args: string[];
  query: URLSearchParams;
}

function parse(hash: string): Route {
  const [path = '', query = ''] = hash.replace(/^#\/?/, '').split('?');
  const parts = path.split('/').filter(Boolean).map(decodeURIComponent);
  return { name: parts[0] ?? '', args: parts.slice(1), query: new URLSearchParams(query) };
}

let cached: { hash: string; route: Route } = { hash: '\u0000', route: parse('') };

function current(): Route {
  const hash = window.location.hash;
  if (hash !== cached.hash) cached = { hash, route: parse(hash) };
  return cached.route;
}

function subscribe(listener: () => void): () => void {
  window.addEventListener('hashchange', listener);
  return () => window.removeEventListener('hashchange', listener);
}

export function useRoute(): Route {
  return useSyncExternalStore(subscribe, current);
}

export function navigate(path: string, options: { replace?: boolean } = {}): void {
  const hash = `#/${path.replace(/^#?\/?/, '')}`;
  if (options.replace) window.location.replace(hash);
  else window.location.hash = hash;
  window.scrollTo(0, 0);
}

export function back(fallback = 'today'): void {
  if (window.history.length > 1) window.history.back();
  else navigate(fallback);
}

export const href = (path: string): string => `#/${path.replace(/^#?\/?/, '')}`;
