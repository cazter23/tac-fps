// Vite settings. Kept minimal on purpose; add only what a real problem needs.
export default {
  // Only the real page decides what gets pre-bundled.
  optimizeDeps: { entries: ['index.html'] },
  server: {
    // Compile the entry while the server starts, not while the browser waits.
    warmup: { clientFiles: ['./src/main.js'] },
  },
};
