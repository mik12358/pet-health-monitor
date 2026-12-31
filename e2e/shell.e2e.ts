import { expect, test } from '@playwright/test';

test('opens on Today, in Italian, with every section reachable', async ({ page }) => {
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));

	await page.goto('/');
	await expect(page.locator('html')).toHaveAttribute('lang', 'it');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Oggi');

	for (const name of ['Storico', 'Grafici', 'Cure', 'Altro', 'Oggi']) {
		await page.getByRole('link', { name }).click();
		await expect(page.getByRole('heading', { level: 1 })).toHaveText(name);
		await expect(page.getByRole('link', { name })).toHaveAttribute('aria-current', 'page');
	}
	expect(errors).toEqual([]);
});

test('remembers English after it is chosen', async ({ page }) => {
	await page.goto('/settings');
	await page.getByText('Inglese').click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('More');

	await page.goto('/');
	await expect(page.locator('html')).toHaveAttribute('lang', 'en');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Today');
});

test('shows a clear page for an unknown address', async ({ page }) => {
	const response = await page.goto('/missing');
	expect(response?.status()).toBe(404);
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Pagina non trovata');
});

test('fits a phone and becomes a side menu on a computer', async ({ page }) => {
	const menu = page.getByRole('navigation');
	const overflow = () =>
		page.evaluate(
			() => document.documentElement.scrollWidth - document.documentElement.clientWidth
		);

	await page.setViewportSize({ width: 360, height: 740 });
	await page.goto('/');
	expect(await overflow()).toBe(0);
	expect((await menu.boundingBox())?.width).toBe(360);

	await page.setViewportSize({ width: 1440, height: 900 });
	expect(await overflow()).toBe(0);
	expect(await menu.boundingBox()).toEqual({ x: 0, y: 0, width: 240, height: 900 });
});
