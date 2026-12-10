import { defineConfig } from '@playwright/test'
const command = process.env.SIDE_QUEST_PWA ? 'preview' : 'dev'
export default defineConfig({
  testDir: './tests',
  workers: 1,
  use: {
    baseURL: process.env.SIDE_QUEST_TEST_URL || 'http://localhost:4173',
    launchOptions: {
      executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE,
      args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
    },
  },
  webServer: process.env.SIDE_QUEST_TEST_URL
    ? undefined
    : { command: `npm run ${command} -- --port 4173 --strictPort --bypass-lock`, url: 'http://localhost:4173' },
})
