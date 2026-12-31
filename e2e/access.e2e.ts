import { expect, test } from '@playwright/test';
import { USER } from './user.js';

test('keeps out anyone who is not signed in', async ({ browser }) => {
	const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
	const page = await context.newPage();
	for (const path of ['/', '/settings/account', '/photos/x.jpg', '/setup']) {
		await page.goto(path);
		await expect(page).toHaveURL(/\/login$/);
	}
	expect((await page.request.post('/api/count', { data: {} })).status()).toBe(401);

	const signIn = async (name: string, password: string) => {
		await page.getByLabel('Nome utente').fill(name);
		await page.getByLabel('Password').fill(password);
		await page.getByRole('button', { name: 'Accedi' }).click();
	};
	await signIn(USER.name, 'wrong-password');
	await expect(page.getByRole('alert')).toHaveText('Nome utente o password non corretti.');
	await signIn(USER.name, USER.password);
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Oggi');

	await page.goto('/settings');
	await page.getByRole('button', { name: 'Esci' }).click();
	await expect(page).toHaveURL(/\/login$/);
	await page.goto('/');
	await expect(page).toHaveURL(/\/login$/);

	// Guessing one name stops being possible after a few attempts.
	for (let i = 0; i < 9; i++) {
		const answer = page.waitForResponse((r) => r.request().method() === 'POST');
		await signIn('nobody', 'wrong-password');
		await answer;
	}
	await expect(page.getByRole('alert')).toContainText('Troppi tentativi');
	await context.close();
});

test('lets a second person in and changes their password', async ({ page, browser }) => {
	const name = `person${Date.now() % 1e6}`;
	await page.goto('/settings/account');
	await page.getByLabel('Nome utente').fill(name);
	await page.getByLabel('Password').first().fill('first-password');
	await page.getByRole('button', { name: 'Crea utente' }).click();
	await expect(page.getByRole('status')).toContainText(name);

	const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
	const other = await context.newPage();
	await other.goto('/login');
	await other.getByLabel('Nome utente').fill(name);
	await other.getByLabel('Password').fill('first-password');
	await other.getByRole('button', { name: 'Accedi' }).click();
	await other.getByRole('link', { name: 'Altro' }).click();
	await other.getByRole('link', { name: 'Utenti e password' }).click();
	const change = async (current: string) => {
		await other.getByLabel('Password attuale').fill(current);
		await other.getByLabel('Nuova password').fill('second-password');
		await other.getByRole('button', { name: 'Cambia password' }).click();
	};
	await change('not-the-password');
	await expect(other.getByRole('alert')).toHaveText('La password attuale non è corretta.');
	await change('first-password');
	await expect(other.getByRole('status')).toContainText('Password cambiata');
	await other.reload();
	await expect(other.getByRole('heading', { level: 1 })).toHaveText('Utenti e password');
	await context.close();
});
