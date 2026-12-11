import { fileURLToPath } from 'node:url';

import { defineConfig } from 'vite';

// `npm run build:runtime` → packages/runtime/dist/studio-rig.iife.js, exposing window.PetStudioRig.createFigure
export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  build: {
    lib: { entry: 'src/iife.ts', name: 'PetStudioRig', formats: ['iife'], fileName: () => 'studio-rig.iife.js' },
    outDir: 'dist',
    emptyOutDir: true,
    minify: true,
    target: 'es2022',
  },
});
