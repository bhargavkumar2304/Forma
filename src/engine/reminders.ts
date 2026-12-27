/** Which phone notifications should be waiting, worked out from the plan, the settings and today's log. */
import { dayOf } from './actions';
import { addDays, dayNumber, weekdayOf } from './dates';
import { mealSlots } from './meals';
import type { AppState, IsoDate, ReminderKind, Weekday } from './types';

export const REMINDER_KINDS: readonly ReminderKind[] = ['weighIn', 'breakfast', 'lunch', 'snack', 'dinner', 'workout'];
/** Reminders are laid out this many days ahead, and again each time the app is opened. */
export const REMINDER_DAYS = 14;
/** iOS keeps at most 64 waiting notifications per app. */
export const MAX_REMINDERS = 60;
/** Enough weigh-ins for the weekly review when not weighing every day. */
export const WEIGH_IN_DAYS: readonly Weekday[] = [0, 2, 5];

export interface PlannedReminder {
  /** Same day and kind, same id. */
  id: number;
  kind: ReminderKind;
  date: IsoDate;
  /** HH:MM, local time. */
  time: string;
  title: string;
  body: string;
  /** Screen a tap opens. */
  route: string;
}

const TEXT: Record<ReminderKind, Pick<PlannedReminder, 'title' | 'body' | 'route'>> = {
  weighIn: { title: 'Quick weigh-in', body: 'Best before breakfast. It keeps your plan accurate.', route: 'today' },
  breakfast: { title: 'Time for breakfast', body: 'Tap for ideas that fit today, or log what you had.', route: 'fuel/now' },
  lunch: { title: 'Time for lunch', body: 'Tap for ideas that fit today, or log what you had.', route: 'fuel/now' },
  snack: { title: 'Time for a snack', body: 'Tap for ideas that fit today, or log what you had.', route: 'fuel/now' },
  dinner: { title: 'Time for dinner', body: 'Tap for ideas that fit today, or log what you had.', route: 'fuel/now' },
  workout: { title: 'Training day', body: 'Your next workout is ready when you are.', route: 'today' },
};

/** Minutes after midnight for HH:MM, or null when it is not a time. */
export function minutesOf(time: string): number | null {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(time);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

/** The reminders that make sense for this plan: no snack reminder for someone who eats three meals. */
export function reminderKinds(state: AppState): ReminderKind[] {
  const slots: string[] = state.plan ? mealSlots(state.plan.profile.mealsPerDay) : [];
  return REMINDER_KINDS.filter((k) => k === 'weighIn' || k === 'workout' || slots.includes(k));
}

const isDone = (state: AppState, kind: ReminderKind, date: IsoDate): boolean => {
  if (kind === 'weighIn') return state.body.some((b) => b.date === date && b.weightKg !== undefined);
  if (kind === 'workout') return state.activeWorkout !== null || state.workouts.some((w) => w.date === date);
  return dayOf(state, date).foods.some((f) => f.meal === kind);
};

/** Everything still to come from this moment, soonest first. What is already logged today is left out. */
export function upcomingReminders(state: AppState, today: IsoDate, nowMinutes: number): PlannedReminder[] {
  if (!state.plan) return [];
  const { times, weighInDaily } = state.settings.reminders;
  const days: Partial<Record<ReminderKind, readonly Weekday[]>> = { workout: state.plan.profile.weekdays, ...(weighInDaily ? {} : { weighIn: WEIGH_IN_DAYS }) };
  const out: Array<PlannedReminder & { at: number }> = [];
  for (const kind of reminderKinds(state)) {
    const at = minutesOf(times[kind].time);
    if (!times[kind].on || at === null) continue;
    for (let d = 0; d < REMINDER_DAYS; d++) {
      const date = addDays(today, d);
      if (days[kind] && !days[kind].includes(weekdayOf(date))) continue;
      if (d === 0 && (at <= nowMinutes || isDone(state, kind, date))) continue;
      out.push({ id: dayNumber(date) * 10 + REMINDER_KINDS.indexOf(kind), kind, date, time: times[kind].time, ...TEXT[kind], at: d * 1440 + at });
    }
  }
  return out
    .sort((a, b) => a.at - b.at)
    .slice(0, MAX_REMINDERS)
    .map(({ at: _, ...r }) => r);
}
