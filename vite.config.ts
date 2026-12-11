import { fileURLToPath } from 'node:url';

import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

import { apiRoutes } from './vite.api.ts';

export default defineConfig({
  base: './',
  plugins: [react(), apiRoutes()],
  resolve: {
    dedupe: ['react', 'react-dom'],
    alias: { '@lobehub/live2d-runtime': fileURLToPath(new URL('./packages/runtime/src/index.ts', import.meta.url)) },
  },
  optimizeDeps: { include: ['react', 'react-dom', 'react-dom/client', 'motion/react', 'motion/react-m', '@lobehub/ui'] },
  server: { host: '0.0.0.0', port: 5173 },
  test: { environment: 'node', include: ['tests/**/*.test.ts'] },
} as never);
