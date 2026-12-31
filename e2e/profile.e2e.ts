import { expect, test } from '@playwright/test';

test('saves a photo and the conditions of the cat', async ({ page }) => {
	await page.goto('/settings/profile');
	const picture = await page.screenshot();
	await page
		.getByLabel('Scegli una foto')
		.setInputFiles({ name: 'cat.png', mimeType: 'image/png', buffer: picture });
	await expect(page.locator('img[src^="blob:"]')).toBeVisible();
	await page.getByRole('button', { name: 'Salva' }).click();
	await expect(page.getByRole('status')).toHaveText('Salvato');
	const photo = page.locator('img[src*="/photos/"]');
	await expect(photo).toBeVisible();
	expect(await photo.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);

	await page.getByRole('button', { name: 'Aggiungi malattia' }).click();
	await page.getByLabel('Malattia', { exact: true }).fill('Asma');
	await page.getByLabel('Data della diagnosi').fill('2024-05-02');
	await page.getByRole('button', { name: 'Salva' }).last().click();
	await expect(page.getByText('Attiva, 2 mag 2024')).toBeVisible();

	await page.getByRole('button', { name: 'Modifica' }).click();
	await page.getByRole('button', { name: 'Rimuovi' }).click();
	await expect(page.getByText('Nessuna malattia registrata.')).toBeVisible();
});
