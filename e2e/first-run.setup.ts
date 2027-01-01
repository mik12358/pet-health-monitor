import { expect, test } from '@playwright/test';
import { USER } from './user.js';

test('creates the first user, the cat and the defaults', async ({ page, context, baseURL }) => {
	await page.goto('/');
	await expect(page).toHaveURL(/\/setup$/);
	await expect(page.getByRole('navigation')).toHaveCount(0);
	await page.getByLabel('Nome utente').fill(USER.name);
	await page.getByLabel('Password').fill(USER.password);
	await page.getByRole('button', { name: 'Crea utente' }).click();

	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Profilo del gatto');
	const cookies = await context.cookies();
	const session = cookies.find((cookie) => cookie.name.includes('session_token'));
	expect(session).toMatchObject({ httpOnly: true, secure: !!baseURL?.startsWith('https:') });

	await page.getByLabel('Nome', { exact: true }).fill('Micio');
	await page.getByLabel('Data di nascita').fill('2020-03-10');
	await page.getByRole('button', { name: 'Salva' }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Oggi');
	await expect(page.getByText('Micio, ')).toBeVisible();

	await page.getByRole('link', { name: 'Predefiniti' }).click();
	const addFood = async (name: string, grams: string, time: string, isTicked = true) => {
		await page.getByRole('button', { name: 'Aggiungi: cibo' }).click();
		await page.getByLabel('Nome del cibo').fill(name);
		await page.getByLabel('Grammi').fill(grams);
		await page.getByLabel('Ora').fill(time);
		if (!isTicked) await page.getByRole('radio', { name: 'Da spuntare' }).check();
		await page.getByRole('button', { name: 'Salva' }).click();
		await expect(page.getByLabel('Nome del cibo')).toHaveCount(0);
	};
	await addFood('Umido pollo', '85', '08:00');
	await addFood('Crocchette', '30', '19:30');
	await addFood('Snack dentale', '5', '16:00', false);
	await expect(page.getByRole('switch', { name: 'Snack dentale' })).not.toBeChecked();

	await page.getByRole('button', { name: 'Aggiungi: note' }).click();
	await page.getByLabel('Testo della nota').fill('Fontanella pulita');
	await page.getByRole('button', { name: 'Salva' }).click();
	await expect(page.getByRole('switch', { name: 'Fontanella pulita' })).toBeChecked();

	await page.getByRole('button', { name: 'Aggiungi: episodi' }).click();
	await page.getByLabel("Nome dell'episodio").fill('vomito');
	await page.getByRole('button', { name: 'Salva' }).click();
	await expect(page.getByRole('button', { name: 'Rimuovi: Vomito' })).toBeVisible();
	await page.getByRole('button', { name: 'Aggiungi: episodi' }).click();
	await page.getByLabel("Nome dell'episodio").fill('Starnuti');
	await page.getByRole('button', { name: 'Salva' }).click();
	await expect(page.getByRole('button', { name: 'Rimuovi: Starnuti' })).toBeVisible();

	await context.storageState({ path: 'test-results/user.json' });
});
