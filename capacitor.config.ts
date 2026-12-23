import type { CapacitorConfig } from '@capacitor/cli';

/**
 * Capacitor wraps the built web app in a native Android shell.
 *
 * The app is a static bundle in `dist` — it needs no server, so the WebView loads
 * from the local filesystem and works offline exactly like the PWA does.
 */
const config: CapacitorConfig = {
  appId: 'app.omniplay.player',
  appName: 'OmniPlay',
  webDir: 'dist',
  android: {
    // Local files must be served over https:// inside the WebView, or the
    // service worker and secure-context APIs are unavailable.
    allowMixedContent: true,
  },
  server: {
    androidScheme: 'https',
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 600,
      backgroundColor: '#0a0b0f',
      androidScaleType: 'CENTER_CROP',
      showSpinner: false,
    },
  },
};

export default config;
