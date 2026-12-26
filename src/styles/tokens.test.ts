/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync('src/styles/tokens.css', 'utf8');
const split = css.indexOf("html[data-theme='light']");
const read = (part: string): Record<string, string> => Object.fromEntries([...part.matchAll(/(--[\w-]+):\s*(#[0-9a-f]{6});/g)].map((m) => [m[1]!, m[2]!]));
const dark = read(css.slice(0, split));
const themes = { dark, light: { ...dark, ...read(css.slice(split)) } };

const luminance = (hex: string): number => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string): number => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
};

describe.each(Object.entries(themes))('%s theme', (_, t) => {
  const TEXT = ['--ink-hi', '--ink', '--ink-dim', '--volt', '--cyan', '--orange', '--rose', '--violet', '--amber', '--teal', '--green', '--red'];
  it.each(TEXT)('%s is readable on every page surface', (name) => {
    for (const surface of ['--bg', '--surface', '--surface-2']) expect(contrast(t[name]!, t[surface]!), surface).toBeGreaterThanOrEqual(4.5);
  });
  it('main buttons are readable', () => {
    expect(contrast(t['--volt-ink']!, t['--volt-fill']!)).toBeGreaterThanOrEqual(7);
  });
});
