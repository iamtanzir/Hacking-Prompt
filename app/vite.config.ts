// SPDX-License-Identifier: AGPL-3.0-or-later
import { defineConfig } from 'vite';

// `base: './'` keeps every asset reference relative, which is what a Tauri window loaded from
// a custom scheme and a Capacitor WebView both expect. There is no path-based routing, so the
// hash router keeps working from a `file:`-like origin.
export default defineConfig({
  base: './',
  build: {
    target: 'es2020',
    outDir: 'dist',
    assetsDir: 'assets',
    sourcemap: false
  },
  server: {
    port: 5173,
    strictPort: true
  },
  preview: {
    port: 4173
  }
});
