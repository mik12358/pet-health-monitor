import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

// Runs last, because the other tests leave data on the pages.
const pages = [
	'/',
	'/history?month=2025-03',
	'/charts?start=2025-03-03&end=2025-03-07',
	'/charts',
	'/treatments',
	'/settings',
	'/settings/profile',
	'/settings/defaults',
	'/settings/import',
	'/settings/export',
	'/settings/account',
	'/settings/install',
	'/settings/backup',
	'/settings/guide'
];

for (const colorScheme of ['light', 'dark'] as const) {
	test(`has no known accessibility problems, ${colorScheme}`, async ({ page }) => {
		await page.emulateMedia({ colorScheme });
		const problems: string[] = [];
		for (const path of pages) {
			await page.goto(path);
			const { violations } = await new AxeBuilder({ page }).analyze();
			for (const { id, nodes } of violations) {
				problems.push(...nodes.map((node) => `${path} ${id}: ${node.html.slice(0, 200)}`));
			}
		}
		expect(problems).toEqual([]);
	});
}
