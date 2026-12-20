// Browser tests for site/index.html. Trial: desktop Chromium only. See docs/playwright-tests-increment-1.md.
const { defineConfig, devices } = require('@playwright/test');

module.exports = defineConfig({
  testDir: 'tests/e2e',
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: 'http://127.0.0.1:8766/',
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  // 8766, not 8765: scripts/preview.sh serves the events app there, with the library at /bibliothek/
  webServer: {
    command: 'python -m http.server 8766 --bind 127.0.0.1 -d site',
    url: 'http://127.0.0.1:8766/',
    reuseExistingServer: false,
    stderr: 'ignore',  // python logs every request there
  },
});
