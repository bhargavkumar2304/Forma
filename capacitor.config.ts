import type { CapacitorConfig } from '@capacitor/cli';

/**
 * Native shell for Android and iOS. The web build in `dist/` is copied into both projects by
 * `npx cap sync`. Change `appId` before a first store release: it can never change afterwards.
 */
const config: CapacitorConfig = {
  appId: 'app.forma.planner',
  appName: 'FORMA',
  webDir: 'dist',
  backgroundColor: '#0a0c0e',
  zoomEnabled: false,
  android: {
    // Only for debug builds: lets chrome://inspect attach to the app.
    webContentsDebuggingEnabled: false,
  },
  ios: {
    // The app lays itself out under the status bar and home indicator with its own safe-area padding.
    contentInset: 'never',
    preferredContentMode: 'mobile',
    allowsLinkPreview: false,
  },
  plugins: {
    SystemBars: {
      // Dark interface: light clock and icons. `css` also gives the page --safe-area-inset-* values on old WebViews.
      style: 'DARK',
      insetsHandling: 'css',
      initialViewportFitValueHint: 'cover',
    },
    SplashScreen: {
      // Hidden by the app as soon as saved data is loaded (see src/native.ts); the duration is only a ceiling.
      launchAutoHide: true,
      launchShowDuration: 2500,
      launchFadeOutDuration: 200,
      backgroundColor: '#0a0c0e',
      showSpinner: false,
    },
  },
};

export default config;
