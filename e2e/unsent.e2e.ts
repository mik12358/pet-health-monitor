import { expect, test, type Page } from '@playwright/test';

const HOUR = 3_600_000;
const waiting = (page: Page) =>
	page.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith('record:')).length);

test('a page left open overnight does not record on yesterday', async ({ page }) => {
	// The server stays on today, so the page must be the one that is a day behind.
	await page.clock.install({ time: Date.now() - 24 * HOUR });
	await page.route('**/healthz', (route) => route.abort());
	await page.goto('/');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Oggi');
	await page.clock.setSystemTime(Date.now() + 24 * HOUR);
	await page.clock.runFor(31_000);
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ieri');
});

test('one record that the server cannot save does not hold the others', async ({ page }) => {
	await page.route('**/api/record', async (route) => {
		const { action } = route.request().postDataJSON() as { action: string };
		if (action === 'episode') await route.fulfill({ status: 500, body: '' });
		else await route.continue();
	});
	await page.goto('/');
	await page.getByRole('button', { name: 'Aggiungi un episodio' }).click();
	await page.getByRole('button', { name: 'Salva' }).click();
	await expect(page.getByText('Il server non riesce a salvare')).toBeVisible();
	const pee = page.getByRole('region', { name: 'Pipì' });
	const sent = page.waitForResponse((r) => r.url().endsWith('/api/record') && r.ok());
	await pee.getByRole('button', { name: 'Aggiungi' }).click();
	await sent;
	await expect.poll(() => waiting(page)).toBe(1);

	await page.unroute('**/api/record');
	await page.getByRole('button', { name: 'Riprova' }).click();
	await expect.poll(() => waiting(page)).toBe(0);
	await page
		.getByRole('button', { name: /^Modifica: / })
		.last()
		.click();
	await page.getByRole('button', { name: 'Rimuovi' }).click();
});

test('text that was just typed is saved, without closing the keyboard', async ({ page }) => {
	await page.goto('/');
	const note = page.getByLabel('Scrivi una nota');
	const before = await note.inputValue();
	const saved = page.waitForResponse((r) => r.url().endsWith('/api/record') && r.ok());
	await note.fill('Prima parte');
	await saved;
	await expect(note).toBeFocused();
	await note.fill('Prima parte, seconda parte');
	await page.evaluate(() => document.querySelector<HTMLElement>('nav a[href="/history"]')!.click());
	await expect(page).toHaveURL(/history/);
	await expect.poll(() => waiting(page)).toBe(0);
	await page.goto('/');
	await expect(note).toHaveValue('Prima parte, seconda parte');
	await note.fill(before);
	await note.blur();
	await expect.poll(() => waiting(page)).toBe(0);
});

test('damaged data on the device does not stop the app', async ({ page }) => {
	await page.goto('/');
	await page.evaluate(() => localStorage.setItem('record:1', '{'));
	await page.reload();
	const sent = page.waitForResponse((r) => r.url().endsWith('/api/record') && r.ok());
	const poop = page.getByRole('region', { name: 'Cacche' });
	await poop.getByRole('button', { name: 'Aggiungi' }).click();
	await sent;
	await page.evaluate(() => localStorage.removeItem('record:1'));
});

test('a note keeps its spaces and new lines while it is written', async ({ page }) => {
	await page.goto('/');
	const note = page.getByLabel('Scrivi una nota');
	const before = await note.inputValue();
	const saved = () => page.waitForResponse((r) => r.url().endsWith('/api/record') && r.ok());
	await note.fill('');
	for (const text of ['Prima ', 'seconda\n']) {
		const answer = saved();
		await note.pressSequentially(text);
		await answer;
		await expect.poll(() => waiting(page)).toBe(0);
	}
	await note.pressSequentially('terza');
	await expect(note).toHaveValue('Prima seconda\nterza');
	await note.fill(before);
	await note.blur();
	await expect.poll(() => waiting(page)).toBe(0);
});
