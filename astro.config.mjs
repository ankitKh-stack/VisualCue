import { join } from 'node:path';
import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://ankitkh-stack.github.io',
  base: '/VisualCue',
  // Absolute, because the tests build this code with a different root that holds sample content.
  srcDir: join(import.meta.dirname, 'src'),
  publicDir: join(import.meta.dirname, 'public'),
  // Keep CSS in files, so the tests can prove that assets load under the base path.
  build: { inlineStylesheets: 'never' },
});
