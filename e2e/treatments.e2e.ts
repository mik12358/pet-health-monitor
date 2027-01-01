import { expect, test } from '@playwright/test';

const addDays = (date: string, days: number) =>
	new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

test('follows a treatment from the plan to the doses of a day', async ({ page }) => {
	await page.goto('/treatments');
	await page.getByRole('button', { name: 'Aggiungi cura' }).click();
	await page.getByLabel('Nome').fill('Antibiotico');
	await page.getByLabel('Dose').fill('0,5');
	await page.getByLabel('Unità').fill('ml');
	await page.getByRole('button', { name: 'Aggiungi orario' }).click();
	const start = addDays(await page.getByLabel('Primo giorno').inputValue(), -3);
	await page.getByLabel('Primo giorno').fill(start);
	await page.getByLabel('Durata in giorni').fill('10');
	await expect(page.getByLabel('Ultimo giorno')).toHaveValue(addDays(start, 9));
	await page.getByRole('button', { name: 'Salva' }).click();

	await expect(page.getByText('Giorno 4 di 10, mancano 6 giorni')).toBeVisible();
	await expect(page.getByText('0,5 ml · 08:00, 20:00')).toBeVisible();
	await expect(page.getByText('Prese 0, saltate 0, non registrate 6')).toBeVisible();

	// Two days before, nothing was recorded. The day starts with both doses selected. One is skipped, and the other then counts as given.
	await page.goto('/');
	for (const heading of ['Ieri', /^\S+ \d/]) {
		await page.getByRole('link', { name: 'Giorno precedente' }).click();
		await expect(page.getByRole('heading', { level: 1 })).toHaveText(heading);
	}
	const morning = page.getByRole('button', { name: 'Antibiotico, 08:00' });
	const evening = page.getByRole('button', { name: 'Antibiotico, 20:00' });
	await expect(morning).toHaveAttribute('aria-pressed', 'true');
	await evening.click();
	await expect(page.getByText('20:00, 0,5 ml, saltata')).toBeVisible();
	await expect(page.getByText('Giorno 2 di 10, mancano 8 giorni').first()).toBeVisible();

	await page.goto('/treatments');
	await expect(page.getByText('Prese 1, saltate 1, non registrate 4')).toBeVisible();
	await page.getByRole('button', { name: 'Prolunga di 1 giorno' }).click();
	await expect(page.getByText('Giorno 4 di 11, mancano 7 giorni')).toBeVisible();

	// To confirm each time: nothing is selected until someone taps it.
	await expect(page.getByText('In Oggi: già spuntata', { exact: true })).toBeVisible();
	await page.getByRole('button', { name: 'Modifica: Antibiotico' }).click();
	await expect(page.getByRole('radio', { name: 'Già spuntata' })).toBeChecked();
	await page.getByRole('radio', { name: 'Da confermare' }).check();
	await page.getByRole('button', { name: 'Salva' }).click();
	await expect(page.getByText('In Oggi: da confermare', { exact: true })).toBeVisible();
	await page.goto('/');
	await expect(morning).toHaveAttribute('aria-pressed', 'false');
});

test('refuses a treatment that ends before it starts, and removes a mistake', async ({ page }) => {
	await page.goto('/treatments');
	await page.getByRole('button', { name: 'Aggiungi cura' }).click();
	await page.getByLabel('Nome').fill('Integratore');
	await page.getByLabel('Unità').fill('compressa');
	await page.getByLabel('Primo giorno').fill('2027-05-10');
	await page.getByLabel('Ultimo giorno').fill('2027-05-01');
	await page
		.locator('form')
		.first()
		.evaluate((form: HTMLFormElement) => (form.noValidate = true));
	await page.getByRole('button', { name: 'Salva' }).click();
	await expect(page.getByRole('alert')).toContainText("L'ultimo giorno");
	await page.getByLabel('Ultimo giorno').fill('');
	await page.getByRole('button', { name: 'Salva' }).click();
	await expect(page.getByRole('alert')).toHaveCount(0);

	await page.getByRole('button', { name: 'Modifica: Integratore' }).click();
	await page.getByRole('button', { name: 'Rimuovi' }).click();
	await expect(page.getByText('Integratore', { exact: true })).toHaveCount(0);
});
