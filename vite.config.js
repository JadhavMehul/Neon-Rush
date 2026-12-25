import { defineConfig } from 'vite';
// base './' so the build works when uploaded to CrazyGames (served from a sub-path)
export default defineConfig({
  base: './',
  build: { outDir: 'dist', assetsInlineLimit: 0, chunkSizeWarningLimit: 1500 },
  server: { host: true },
});
