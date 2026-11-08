import { fileURLToPath } from 'node:url';

// Build the game and the standalone operations preview as separate HTML entries.
export default {
  optimizeDeps: { entries: ['index.html', 'src/ui/index.html'] },
  build: {
    rollupOptions: {
      input: {
        game: fileURLToPath(new URL('./index.html', import.meta.url)),
        operations: fileURLToPath(new URL('./src/ui/index.html', import.meta.url)),
      },
    },
  },
  server: {
    // Compile the entry while the server starts, not while the browser waits.
    warmup: { clientFiles: ['./src/main.js'] },
  },
};
