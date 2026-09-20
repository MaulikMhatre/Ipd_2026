import { defineConfig } from 'vite';
import path from 'path';

export default defineConfig({
  root: __dirname,
  server: {
    port: 5174,
    open: true,
  },
  resolve: {
    alias: {
      '@elastic-layout/core': path.resolve(__dirname, '../../packages/core/src/index.ts'),
    },
  },
});
