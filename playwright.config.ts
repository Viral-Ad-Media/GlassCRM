import { join } from "node:path";
import { tmpdir } from "node:os";
import { defineConfig } from "@playwright/test";
const frontendPort = Number(process.env.GLASSCRM_TEST_FRONTEND_PORT ?? 3000);
const apiPort = Number(process.env.GLASSCRM_TEST_API_PORT ?? 3001);
const baseURL = `http://127.0.0.1:${frontendPort}`;
const accountMailbox = join(
  tmpdir(),
  `glasscrm-account-mail-${process.pid}.txt`,
);
const apiURL = `http://127.0.0.1:${apiPort}`;

export default defineConfig({
  testDir: "./tests/browser",
  workers: 1,
  metadata: { accountMailbox },
  use: {
    baseURL,
    viewport: { width: 1280, height: 800 },
    launchOptions: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
      ? {
          executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
          args: [
            "--no-sandbox",
            "--disable-dev-shm-usage",
            "--disable-gpu",
            "--no-zygote",
          ],
        }
      : {},
  },
  webServer: [
    {
      command: `npm run dev -- --port ${frontendPort}`,
      url: baseURL,
      env: { GLASSCRM_DEV_API_URL: apiURL },
      reuseExistingServer: false,
    },
    {
      command: "node --import tsx tests/browser-server.ts",
      url: `${apiURL}/api/health`,
      env: {
        GLASSCRM_TEST_API_PORT: String(apiPort),
        GLASSCRM_TEST_FRONTEND_PORT: String(frontendPort),
        GLASSCRM_TEST_ACCOUNT_MAIL: accountMailbox,
      },
      reuseExistingServer: false,
    },
  ],
});
