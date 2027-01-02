import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

// Build the game and standalone previews as separate HTML entries.
export default defineConfig({
  optimizeDeps: {
    entries: [
      'index.html', 'src/ui/index.html', 'src/ui/hud-demo.html', 'src/ui/settings.html',
      'src/mapgraph/nightingale.html', 'src/audio/demo.html',
    ],
  },
  build: {
    rollupOptions: {
      input: {
        game: fileURLToPath(new URL('./index.html', import.meta.url)),
        operations: fileURLToPath(new URL('./src/ui/index.html', import.meta.url)),
        hud: fileURLToPath(new URL('./src/ui/hud-demo.html', import.meta.url)),
        settings: fileURLToPath(new URL('./src/ui/settings.html', import.meta.url)),
        nightingale: fileURLToPath(new URL('./src/mapgraph/nightingale.html', import.meta.url)),
        audio: fileURLToPath(new URL('./src/audio/demo.html', import.meta.url)),
      },
    },
  },
  server: {
    // Compile the entry while the server starts, not while the browser waits.
    warmup: { clientFiles: ['./src/main.ts'] },
  },
});
