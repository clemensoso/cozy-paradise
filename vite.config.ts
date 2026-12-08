import { defineConfig } from 'vite';

// Relative base so the build works on GitHub Pages (/cozy-paradise/) and locally.
export default defineConfig({
  base: './',
  build: { chunkSizeWarningLimit: 800 },
});
