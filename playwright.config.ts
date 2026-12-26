import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests',
  forbidOnly: !!process.env.CI,
  timeout: 60_000, // a test may build the whole site
  use: {
    channel: 'chrome',
    launchOptions: {
      // Windows dev laptop only: keep Chrome off the integrated GPU, which crashes it.
      args: process.platform === 'win32' ? ['--force_high_performance_gpu', '--use-angle=d3d11'] : [],
    },
  },
});
