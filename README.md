# FORMA

A personal plan toward the body you want, built from your own numbers and corrected every week from your own results.

FORMA is one codebase that ships three ways: a native Android app, a native iOS app, and an installable offline-first web app. It keeps all data on the device and needs no account.

## What it does

1. **Measures where you are.** Height, weight and a body-fat estimate (pick the figure that looks like you, or use the tape-measure method).
2. **Lets you pick where you want to be.** Six goal physiques per sex, or a custom body-fat and muscle target. Unrealistic targets are pulled back to what is achievable and healthy, and the app says why.
3. **Builds a dated roadmap.** Phases for losing fat, building muscle, reshaping and maintaining, in the right order, with diet breaks, a goal date, and calories and macros for each phase. It compares several safe orders of phases and keeps the quickest, and “Get there sooner” offers faster options with their dates.
4. **Writes the training program.** A split that fits your days, session length, equipment (from nothing at all to a full gym) and sore joints, with 252 exercises, each with an animated demonstration, form cues and common mistakes.
5. **Coaches each session.** Every set has a target taken from what you did last time. Bodyweight moves graduate to harder variations when you outgrow them.
6. **Corrects itself.** A weekly review compares your real weight trend with the plan and moves calories by a small step, never below a safe floor.
7. **Keeps you going.** XP, levels, 47 achievements, weekly goals and a streak that forgives a missed day. Nothing is taken away for missing a session.

Also: a food log that searches thousands of foods offline (Indian dishes, USDA foods and packets sold in India, by English or Hindi name and with spelling mistakes), a generated meal plan that hits your targets in Indian or mixed style for six diets including egg-free vegetarian and Jain, twelve allergy filters plus single foods to leave out, saved meals and one-tap repeats of an earlier day, “What should I eat now?” with dishes sized to what is left of the day, a barcode scanner that works without internet and remembers packets you type in yourself, private progress photos with a before and after slider, progress charts, personal records, metric and imperial units, backup export and import. Light and dark themes (or match the device), a large text size, and a “?” next to gym terms that explains them in plain words.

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

## Android and iOS apps

The same code ships as a native app on both platforms through [Capacitor](https://capacitorjs.com): `android/` is a complete Android Studio project and `ios/` a complete Xcode project, each wrapping the web build. In the native apps:

- your data is saved as a file in the app's private storage (and included in the phone's own backup), not in browser storage;
- the Android back button and back gesture close sheets, step back through set-up, ask before leaving a workout, and only then leave the app;
- reminders for meals, workouts and weigh-ins arrive as notifications at the times you choose, without internet, and skip what is already logged;
- steps and sleep can be filled in from Health Connect or Apple Health (read only, off until you switch it on; on Android 13 and older this needs Google's Health Connect app);
- progress photos are saved as files that only the app can open, outside the gallery and the cloud backup;
- haptics, keep-screen-awake and the launch screen use the native APIs;
- "Export backup" opens the system share sheet.

### Android

Needs Android Studio (or JDK 21 plus the Android SDK with platform 36). The app runs on Android 8 and newer.

```bash
npm install
npm run android        # builds the web app, syncs it, opens Android Studio: press Run
npm run android:apk    # or build a debug APK from the terminal:
                       # android/app/build/outputs/apk/debug/app-debug.apk
```

For the Play Store, build a signed release bundle in Android Studio (Build > Generate Signed App Bundle).

### iOS

Needs a Mac with Xcode 16 or later. An Apple ID is enough to run on your own iPhone; the App Store needs a paid Apple Developer account.

```bash
npm install
npm run ios            # builds the web app, syncs it, opens Xcode
```

In Xcode: select the App target, choose your team under Signing & Capabilities, pick a device or simulator, press Run. Dependencies come through Swift Package Manager; there is no CocoaPods step.

### Things to know

- After any change to the web code, run `npm run native:sync` (the `android` and `ios` commands do it for you).
- The app id is `app.forma.planner` (in `capacitor.config.ts`, `android/app/build.gradle` and the Xcode target). Change it to one you own before a first store release: it cannot change afterwards.
- On iPhone, reading steps and sleep needs the HealthKit capability (`ios/App/App/App.entitlements`), which Xcode sets up for your team when you sign the app.
- The health plugin asks for many permissions; `AndroidManifest.xml` removes all but reading steps and sleep. Check that list again after updating the plugin.
- `npm run native:assets` redraws every launcher icon and launch screen from `public/icons/icon.svg`.
- Capacitor is pinned to version 8 because version 9 needs Node 24.

### Without a store

Host the `dist/` folder on any static host over HTTPS, open it on the phone, and choose "Install app" or "Add to Home Screen". This is the installable web version; it works offline too.

## How it is built

```
src/engine/    Pure TypeScript. All the logic: body model, energy and macros, roadmap,
               program design, progression, weekly adaptation, XP. No React, no DOM,
               no clock: "today" and random seeds are passed in, so everything is testable.
src/state/     One zustand store over the engine's actions, saved to IndexedDB.
src/ui/        React screens, the design kit, the body figure, exercise animations, charts.
src/native.ts  The only file that talks to Capacitor: storage, haptics, back button, sharing.
android/ ios/  The native projects that wrap the web build.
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
