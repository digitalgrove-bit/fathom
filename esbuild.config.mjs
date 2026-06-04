import * as esbuild from 'esbuild';
import { cpSync, mkdirSync } from 'fs';

// Ensure dist directories exist
mkdirSync('dist/popup', { recursive: true });
mkdirSync('dist/styles', { recursive: true });
mkdirSync('dist/icons', { recursive: true });

// Build service worker
await esbuild.build({
  entryPoints: ['src/shell/service-worker.ts'],
  bundle: true,
  outfile: 'dist/service-worker.js',
  format: 'iife',
  target: 'chrome120',
  sourcemap: true,
});

// Build content script
await esbuild.build({
  entryPoints: ['src/shell/content-script.ts'],
  bundle: true,
  outfile: 'dist/content-script.js',
  format: 'iife',
  target: 'chrome120',
  sourcemap: true,
});

// Build popup script
await esbuild.build({
  entryPoints: ['src/shell/popup/popup.ts'],
  bundle: true,
  outfile: 'dist/popup/popup.js',
  format: 'iife',
  target: 'chrome120',
  sourcemap: true,
});

// Copy static files
cpSync('src/manifest.json', 'dist/manifest.json');
cpSync('src/shell/popup/popup.html', 'dist/popup/popup.html');
cpSync('src/shell/popup/popup.css', 'dist/popup/popup.css');
cpSync('styles/content.css', 'dist/styles/content.css');
cpSync('assets/icons', 'dist/icons', { recursive: true });

console.log('Build complete → dist/');
