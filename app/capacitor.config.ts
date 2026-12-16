// SPDX-License-Identifier: AGPL-3.0-or-later
import type { CapacitorConfig } from '@capacitor/cli';

// Android and iOS load the same Vite build that the browser and Tauri use. There are no
// Capacitor plugins and no native bridge calls: the app is a reader, so the WebView alone is
// enough and the app needs no runtime permission on either platform.
const config: CapacitorConfig = {
  appId: 'dev.hackingprompt.app',
  appName: 'Hacking Prompt',
  webDir: 'dist',
  backgroundColor: '#07130c',
  android: {
    allowMixedContent: false
  },
  ios: {
    contentInset: 'always'
  },
  server: {
    androidScheme: 'https'
  }
};

export default config;
