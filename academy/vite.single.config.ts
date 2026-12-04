// Builds the whole app into ONE self-contained index.html (dist-single/) for hosts that serve a single page,
// such as the Claude app on iPhone. No service worker: progress syncs through the host instead.
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

export default defineConfig({
  base: './',
  plugins: [
    react(),
    tailwindcss(),
    viteSingleFile(),
    {
      // Drop links to separate icon and manifest files: the single page carries nothing but itself
      name: 'strip-external-links',
      transformIndexHtml: (html) => html.replace(/\s*<link rel="(icon|apple-touch-icon|manifest)"[^>]*>/g, ''),
    },
    {
      name: 'stub-pwa-register',
      resolveId: (id) => (id === 'virtual:pwa-register' ? '\0pwa-stub' : null),
      load: (id) => (id === '\0pwa-stub' ? 'export function registerSW() { return () => {}; }' : null),
    },
  ],
  build: { outDir: 'dist-single', emptyOutDir: true, copyPublicDir: false },
});
