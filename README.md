# FORMA

A personal plan toward the body you want, built from your own numbers and corrected every week from your own results.

FORMA is an installable, offline-first web app (PWA). It runs on Android, iOS and desktop from one codebase, keeps all data on the device, and needs no account.

## What it does

1. **Measures where you are.** Height, weight and a body-fat estimate (pick the figure that looks like you, or use the tape-measure method).
2. **Lets you pick where you want to be.** Six goal physiques per sex, or a custom body-fat and muscle target. Unrealistic targets are pulled back to what is achievable and healthy, and the app says why.
3. **Builds a dated roadmap.** Cut, lean-build, recomp and maintenance phases in the right order, with diet breaks, a goal date, and calories and macros for each phase.
4. **Writes the training program.** A split that fits your days, session length, equipment (from nothing at all to a full gym) and sore joints, with 252 exercises, each with an animated demonstration, form cues and common mistakes.
5. **Coaches each session.** Every set has a target taken from what you did last time. Bodyweight moves graduate to harder variations when you outgrow them.
6. **Corrects itself.** A weekly review compares your real weight trend with the plan and moves calories by a small step, never below a safe floor.
7. **Keeps you going.** XP, levels, 47 achievements, weekly quests and a streak that forgives a missed day. Nothing is taken away for missing a session.

Also: a food log with 167 common foods, a generated meal plan that hits your macros for four diet styles, progress charts, personal records, metric and imperial units, backup export and import.

## Run it

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # unit tests (engine, meal plans, animation rig)
npm run e2e        # full flows in a real browser (uses the installed Chrome)
npm run build      # production build in dist/, with the offline service worker
npm run preview    # serve the production build
```

Add `?demo=1` to the address (for example `http://localhost:5173/?demo=1`) to explore with nine weeks of sample history. `?demo=home` and `?demo=gym` give other people. Demo sessions are never saved.

To put it on a phone, host the `dist/` folder on any static host over HTTPS, open it, and choose "Install app" or "Add to Home Screen".

## How it is built

```
src/engine/    Pure TypeScript. All the logic: body model, energy and macros, roadmap,
               program design, progression, weekly adaptation, XP. No React, no DOM,
               no clock: "today" and random seeds are passed in, so everything is testable.
src/state/     One zustand store over the engine's actions, saved to IndexedDB.
src/ui/        React screens, the design kit, the body figure, exercise animations, charts.
tests/e2e/     Playwright flows.
dev/           Stand-alone pages for looking at the figure, the animations and the tokens.
```

The engine is the product; the interface only displays and calls it. `src/engine/simulate.ts` plays a whole simulated person through months of training, eating and weekly reviews, and the tests use it to check that plans stay sane over time.

## Where the numbers come from

Every formula is a published one (Mifflin-St Jeor and Katch-McArdle for energy, the US Navy method for body fat, fat-free mass index for muscle limits, evidence-based ranges for rate of loss, protein and training volume). The app lists its sources on the "How FORMA works" screen, with the constants named in `src/engine/energy.ts`, `body.ts` and `roadmap.ts`.

## Limits

- It gives general guidance for healthy adults. It is not medical advice.
- Body-fat figures, calorie needs and timelines are estimates. The weekly review exists because the first estimate is never exactly right.
- Food values are typical figures per 100 g and will differ from the packet in your kitchen.
- Data lives in the browser on one device. Use the backup export to move or keep it.
