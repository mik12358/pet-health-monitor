import { rmSync } from 'node:fs';
import { defineConfig, devices } from '@playwright/test';

// Set BASE_URL to test an app that is already running, such as the Docker containers.
// It must be empty: the first test creates the first user.
const external = process.env.BASE_URL;
const dataDir = 'test-results/data';
// Workers load this file too, and by then the app is using the folder.
if (!external && process.env.TEST_WORKER_INDEX === undefined) {
	rmSync(dataDir, { recursive: true, force: true });
}

export default defineConfig({
	testDir: 'e2e',
	forbidOnly: !!process.env.CI,
	workers: 1, // the tests share one cat
	use: {
		...devices['Pixel 7'],
		baseURL: external ?? 'http://localhost:4173',
		ignoreHTTPSErrors: !!external, // the local certificate authority is not trusted by the test browser
		actionTimeout: 5000,
		locale: 'it-IT',
		channel: process.env.PLAYWRIGHT_CHANNEL
	},
	projects: [
		{ name: 'setup', testMatch: 'first-run.setup.ts' },
		{
			name: 'app',
			testMatch: '*.e2e.ts',
			dependencies: ['setup'],
			use: { storageState: 'test-results/user.json' }
		}
	],
	webServer: external
		? undefined
		: {
				command: 'node build',
				url: 'http://localhost:4173/healthz',
				env: { PORT: '4173', ORIGIN: 'http://localhost:4173', DATA_DIR: dataDir }
			}
});
