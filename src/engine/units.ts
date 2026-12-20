import type { UnitSystem } from './types';

/** Unit conversion and display formatting. The engine stores metric; these are for the edges. */

export const KG_PER_LB = 0.45359237;
export const CM_PER_IN = 2.54;
export const ML_PER_FLOZ = 29.5735296;

export const kgToLb = (kg: number): number => kg / KG_PER_LB;
export const lbToKg = (lb: number): number => lb * KG_PER_LB;
export const cmToIn = (cm: number): number => cm / CM_PER_IN;
export const inToCm = (inches: number): number => inches * CM_PER_IN;
export const mlToFlOz = (ml: number): number => ml / ML_PER_FLOZ;
export const flOzToMl = (floz: number): number => floz * ML_PER_FLOZ;

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Round to a number of decimals without float noise ("1.005" → 1.01 is not attempted; this is display rounding). */
export function round(value: number, decimals = 0): number {
  const f = 10 ** decimals;
  return Math.round(value * f) / f;
}

/** Round to the nearest multiple of `step` (step > 0). */
export function roundTo(value: number, step: number): number {
  return round(Math.round(value / step) * step, 4);
}

export function cmToFeetInches(cm: number): { feet: number; inches: number } {
  const total = Math.round(cmToIn(cm));
  return { feet: Math.floor(total / 12), inches: total % 12 };
}

export function feetInchesToCm(feet: number, inches: number): number {
  return inToCm(feet * 12 + inches);
}

/** Body weight or lifted weight as a number in the user's unit. */
export function weightValue(kg: number, units: UnitSystem, decimals = 1): number {
  return round(units === 'imperial' ? kgToLb(kg) : kg, decimals);
}

export function weightUnit(units: UnitSystem): 'kg' | 'lb' {
  return units === 'imperial' ? 'lb' : 'kg';
}

/** '82.4 kg' / '181.7 lb'. */
export function formatWeight(kg: number, units: UnitSystem, decimals = 1): string {
  return `${weightValue(kg, units, decimals)} ${weightUnit(units)}`;
}

/** A value typed by the user in their unit → kg. */
export function parseWeight(value: number, units: UnitSystem): number {
  return units === 'imperial' ? lbToKg(value) : value;
}

/** '178 cm' / '5′10″'. */
export function formatHeight(cm: number, units: UnitSystem): string {
  if (units === 'metric') return `${Math.round(cm)} cm`;
  const { feet, inches } = cmToFeetInches(cm);
  return `${feet}′${inches}″`;
}

/** Tape measurements: '81.0 cm' / '31.9 in'. */
export function formatLength(cm: number, units: UnitSystem, decimals = 1): string {
  return units === 'imperial' ? `${round(cmToIn(cm), decimals)} in` : `${round(cm, decimals)} cm`;
}

export function lengthValue(cm: number, units: UnitSystem, decimals = 1): number {
  return round(units === 'imperial' ? cmToIn(cm) : cm, decimals);
}

export function parseLength(value: number, units: UnitSystem): number {
  return units === 'imperial' ? inToCm(value) : value;
}

/** '2.6 L' / '88 fl oz'. */
export function formatVolume(ml: number, units: UnitSystem): string {
  return units === 'imperial' ? `${Math.round(mlToFlOz(ml))} fl oz` : `${round(ml / 1000, 1)} L`;
}

/**
 * The smallest sensible jump for a lifted weight, in kg, in the user's unit system.
 * Metric plates step by 2.5 kg (1.25 kg a side); imperial by 5 lb. Dumbbells step by 2 kg / 5 lb.
 */
export function loadStepKg(implement: 'barbell' | 'dumbbell' | 'machine' | 'kettlebell', units: UnitSystem): number {
  if (units === 'imperial') {
    if (implement === 'kettlebell') return lbToKg(10);
    return lbToKg(5);
  }
  if (implement === 'barbell') return 2.5;
  if (implement === 'dumbbell') return 2;
  if (implement === 'kettlebell') return 4;
  return 5;
}

/** Snap a lifted weight to the nearest step that exists in the user's unit system (never below one step). */
export function snapLoadKg(kg: number, stepKg: number): number {
  return Math.max(stepKg, round(Math.round(kg / stepKg) * stepKg, 6));
}

/** 'm:ss' for timers. */
export function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r < 10 ? '0' : ''}${r}`;
}

/** '1 h 05 min' / '42 min'. */
export function formatDuration(totalSeconds: number): string {
  const mins = Math.round(totalSeconds / 60);
  if (mins < 60) return `${mins} min`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${h} h ${m < 10 ? '0' : ''}${m} min`;
}
