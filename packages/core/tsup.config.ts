import { defineConfig } from 'tsup';

export default defineConfig({
  entry: {
    index: 'src/index.ts',
    worker: 'src/worker/physics.worker.ts',
    cli: 'src/cli.ts',
  },
  format: ['esm', 'cjs'],
  dts: true,
  splitting: false,
  sourcemap: true,
  clean: true,
  minify: false, // Turned off temporarily to prevent code-stripping bugs
  treeshake: false,
  target: 'es2022',
  banner: ({ entry }) => {
    if (entry === 'cli') {
      return { js: '#!/usr/bin/env node' };
    }
    return {};
  },
});