import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: ".",
  testMatch: [
    "chat-viewport.browser-test.ts",
    "provider-dashboard.browser-test.ts",
    "registered-page-browser.bun.test.ts",
    "react-pages-browser.bun.test.ts",
    "inline-settings.browser-test.ts",
    "settings-timeout.bun.test.ts",
    "integration/initial-installation.browser-test.ts",
    "integration/chat-recovery.browser-test.ts",
    "integration/tool-apps.browser-test.ts",
    "integration/files-workspace.browser-test.ts",
    "integration/author-upgrade.browser-test.ts",
    "integration/reminder-notifications.browser-test.ts",
    "integration/mind-consent.browser-test.ts",
    "integration/memory-settings.browser-test.ts",
    "integration/mail-preview.browser-test.ts",
  ],
  outputDir: "node_modules/.cache/chrona-playwright/results",
  timeout: 60_000,
  use: {
    browserName: "chromium",
    launchOptions: { executablePath: process.env.CHRONA_TEST_CHROME },
    viewport: { width: 800, height: 600 },
    locale: "en-US",
    serviceWorkers: "block",
    actionTimeout: 8_000,
    navigationTimeout: 8_000,
  },
});
