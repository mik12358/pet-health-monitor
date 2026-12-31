import { expect, test, type Page } from '@playwright/test';

const counter = (page: Page, name: string) => page.getByRole('region', { name });

test('records a whole day in flight mode and sends it once', async ({ page, context }) => {
	await page.goto('/');
	const isReady = await page.evaluate(() => isSecureContext && location.protocol === 'http:');
	test.skip(!isReady, 'browsers refuse a service worker over an unknown certificate');
	// The first visit prepares the device.
	await page.evaluate(() => navigator.serviceWorker.ready);
	await page.waitForFunction(
		() => !!navigator.serviceWorker.controller && !!localStorage.getItem('snapshot')
	);

	await context.setOffline(true);
	await page.goto('/history');
	await expect(page).toHaveURL(/\/offline$/);
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Oggi');
	await expect(page.getByText('Senza connessione')).toBeVisible();
	const previous = page.getByRole('link', { name: 'Giorno precedente' });
	let address = '';
	for (let i = 0; i < 3; i++) {
		address = (await previous.getAttribute('href'))!;
		await previous.click();
		await expect(page).toHaveURL(address);
	}

	const pee = counter(page, 'Pipì');
	for (let i = 0; i < 3; i++) await pee.getByRole('button', { name: 'Aggiungi' }).click();
	await page.getByRole('button', { name: 'Crocchette, 19:30', exact: true }).click();
	await page.getByLabel('Peso').fill('420');
	await page.getByLabel('Peso').press('Enter');
	await expect(page.getByRole('alert')).toContainText('4,20');
	await page.getByLabel('Peso').fill('4,3');
	await page.getByLabel('Peso').press('Enter');
	await expect(page.getByRole('alert')).toHaveCount(0);
	await page.getByRole('button', { name: 'Aggiungi pasto' }).click();
	await page.getByLabel('Nome del cibo').fill('Salmone');
	await page.getByLabel('Grammi').fill('15');
	await page.getByRole('button', { name: 'Salva' }).click();
	await page.getByRole('button', { name: 'Aggiungi un episodio' }).click();
	await page.getByRole('button', { name: 'Salva' }).click();
	await page.getByRole('button', { name: 'Conferma giornata' }).click();

	const isComplete = async () => {
		await expect(pee.getByRole('status')).toHaveText('3');
		await expect(
			page.getByRole('button', { name: 'Crocchette, 19:30', exact: true })
		).toHaveAttribute('aria-pressed', 'false');
		await expect(page.getByLabel('Peso')).toHaveValue('4,30');
		await expect(page.getByText('Salmone', { exact: true })).toHaveCount(1);
		await expect(page.getByRole('button', { name: /^Rimuovi: / })).toHaveCount(1);
		await expect(page.getByText('Giornata confermata')).toBeVisible();
	};
	await isComplete();
	// Closing the app loses nothing.
	await page.reload();
	await isComplete();
	await expect(page.getByText('Modifiche da inviare: 8.')).toBeVisible();

	// The answer to the first record gets lost, so it is sent twice.
	let lost = false;
	await page.route('**/api/record', async (route) => {
		if (lost) return route.continue();
		lost = true;
		await route.fetch();
		await route.abort();
	});
	await context.setOffline(false);
	await expect(page.getByText('Modifiche da inviare: 8.')).toBeVisible();
	await expect.poll(() => lost).toBe(true);
	await page.goto(address); // from the copy to the real page
	await expect(page).toHaveURL(address.replace('/offline', '/'));
	await expect(page.getByText('Modifiche da inviare')).toHaveCount(0);
	await expect
		.poll(() =>
			page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('record:')).length)
		)
		.toBe(0);
	await page.reload();
	await isComplete();
});
