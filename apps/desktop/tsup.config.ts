import { defineConfig } from 'tsup';

export default defineConfig([
  {
    entry: { 'main/main': 'src/main/main.ts' },
    format: ['cjs'],
    outExtension: () => ({ js: '.cjs' }),
    platform: 'node',
    target: 'node22',
    sourcemap: true,
    clean: true,
    external: ['electron'],
    noExternal: ['@rent/shared-config', '@rent/shared-types'],
  },
  {
    entry: { 'preload/index': 'src/preload/index.ts' },
    format: ['cjs'],
    outExtension: () => ({ js: '.cjs' }),
    platform: 'node',
    target: 'node22',
    sourcemap: true,
    clean: false,
    external: ['electron'],
    noExternal: ['@rent/shared-config', '@rent/shared-types'],
  },
]);
