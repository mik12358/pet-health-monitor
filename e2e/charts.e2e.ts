import { expect, test, type Page } from '@playwright/test';

const csv = [
	'Data;Pipì;Cacche;Peso;Cibo',
	'03/03/2025;3;1;4,10;Umido renal 80 g',
	'04/03/2025;0;1;;',
	'06/03/2025;4;;4,25;"Umido renal 85 g; Umido renal 20"'
].join('\r\n');

const chart = (page: Page, title: string) =>
	page.locator('section').filter({ has: page.getByRole('heading', { name: title, exact: true }) });
const row = (page: Page, title: string, day: string) =>
	chart(page, title).getByRole('row', { name: day }).getByRole('cell');

test('charts and history say what the diary says', async ({ page }) => {
	await page.goto('/settings/import');
	await page
		.getByLabel('Scegli un file')
		.setInputFiles({ name: 'marzo.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
	await page.getByRole('button', { name: 'Importa 3 giorni' }).click();
	await expect(page.getByRole('status')).toHaveText('Import completato. Giorni salvati: 3.');
	await page.goto('/?date=2025-03-05');
	await page.getByRole('button', { name: 'Aggiungi un episodio' }).click();
	await page.getByRole('button', { name: 'Salva' }).click();
	await expect(page.getByRole('button', { name: 'Salva' })).toHaveCount(0);

	await page.goto('/charts?start=2025-03-03&end=2025-03-07');
	for (const title of ['Peso e cure', 'Pipì', 'Cibo', 'Episodi per settimana']) {
		await chart(page, title).getByText('Mostra i valori').click();
	}
	// A recorded zero stays a zero, and a missing day is never one.
	await expect(row(page, 'Pipì', '3 mar 2025').first()).toHaveText('3');
	await expect(row(page, 'Pipì', '4 mar 2025').first()).toHaveText('0');
	await expect(row(page, 'Pipì', '5 mar 2025').first()).toHaveText('–');
	await expect(chart(page, 'Pipì')).toContainText('Media 2,3 al giorno');
	await expect(row(page, 'Peso e cure', '6 mar 2025').first()).toHaveText('4,25');
	await expect(chart(page, 'Peso e cure')).toContainText('Ultimo 4,25 kg, +0,15 kg');
	await expect(row(page, 'Cibo', '6 mar 2025').last()).toHaveText('105');
	await expect(row(page, 'Cibo', '4 mar 2025').first()).toHaveText('–');
	await expect(row(page, 'Episodi per settimana', 'Settimana').first()).toHaveText('1');

	// A tap on the last day of the chart selects it, and leads to it.
	const plot = chart(page, 'Pipì').getByRole('img').first();
	await plot.scrollIntoViewIfNeeded();
	const box = (await plot.boundingBox())!;
	await plot.click({ position: { x: box.width - 90, y: 100 } });
	await expect(chart(page, 'Pipì').getByRole('status')).toContainText('6 mar 2025');
	await chart(page, 'Pipì').getByRole('link', { name: 'Apri il giorno' }).click();
	await expect(page).toHaveURL(/date=2025-03-06/);
});

test('changes the period of every chart at once', async ({ page }) => {
	await page.goto('/charts');
	const week = page.getByRole('button', { name: '7 giorni' });
	await week.click();
	await expect(week).toHaveAttribute('aria-pressed', 'true');
	await page.getByLabel('Dal').fill('2025-01-01');
	await expect(page).toHaveURL(/start=2025-01-01/);
	await expect(chart(page, 'Pipì')).toContainText('settimana per settimana');
});

test('browses and filters the history', async ({ page }) => {
	await page.goto('/history?month=2025-03');
	const days = chart(page, 'Giorni del mese');
	await expect(days.getByRole('link')).toHaveCount(31);

	// Food appears only when asked for, and the choice outlives a reload.
	const food = days.getByText('Umido renal').filter({ visible: true });
	const showFood = page.getByLabel('Mostra il cibo mangiato');
	await expect(showFood).not.toBeChecked();
	await expect(food).toHaveCount(0);
	await showFood.check();
	await expect(food).toHaveCount(2);
	await page.reload();
	await expect(showFood).toBeChecked();
	await expect(food).toHaveCount(2);
	await showFood.uncheck();
	await expect(food).toHaveCount(0);

	const filter = page.getByRole('combobox', { name: 'Mostra' });
	await filter.selectOption('Con episodi');
	await expect(days.getByRole('link')).toHaveText(['mer 5']);
	await filter.selectOption('Con il peso');
	await expect(days.getByRole('link')).toHaveText(['gio 6', 'lun 3']);

	await page.getByRole('link', { name: 'Mese precedente' }).click();
	await expect(page.getByRole('heading', { name: 'febbraio 2025' })).toBeVisible();
	await page.goto('/history');
	await expect(page.getByRole('link', { name: 'Mese successivo' })).toHaveCount(0);
	await page.goto('/history?month=2025-03');
	await page.getByRole('link', { name: 'mercoledì 5 marzo: Con un episodio' }).click();
	await expect(page).toHaveURL(/date=2025-03-05/);
});
