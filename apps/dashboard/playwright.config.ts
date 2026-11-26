import { defineConfig } from "@playwright/test";

const port = 3310;
const baseURL = `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: "./tests",
  use: {
    baseURL,
    launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE },
  },
  webServer: {
    command: `node node_modules/next/dist/bin/next dev --hostname 127.0.0.1 --port ${port}`,
    url: `${baseURL}/login`,
    env: { NEXT_PUBLIC_API_URL: "http://127.0.0.1:3311" },
    timeout: 120_000,
  },
});
