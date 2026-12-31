import { defineConfig, devices } from '@playwright/test';

// Set BASE_URL to test an app that is already running, such as the Docker containers.
const external = process.env.BASE_URL;

export default defineConfig({
	testDir: 'e2e',
	testMatch: '*.e2e.ts',
	forbidOnly: !!process.env.CI,
	use: {
		...devices['Pixel 7'],
		baseURL: external ?? 'http://localhost:4173',
		ignoreHTTPSErrors: !!external, // the local certificate authority is not trusted by the test browser
		locale: 'it-IT',
		channel: process.env.PLAYWRIGHT_CHANNEL
	},
	webServer: external
		? undefined
		: {
				command: 'node build',
				url: 'http://localhost:4173/healthz',
				env: { PORT: '4173', ORIGIN: 'http://localhost:4173', DATA_DIR: 'test-results/data' }
			}
});
