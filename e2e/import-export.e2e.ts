import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

const csv = [
	'Data;Pipì;Cacche;Peso;Cibo;Colore',
	'03/02/2025;3;1;4,15;Umido renal 80 g;rosso',
	'04/02/2025;2;0;;Umido renal 85 g; Crocchette 20;',
	'05/02/2025;boh;1;;;',
	'99/02/2025;1;1;;;'
];
csv[2] = '04/02/2025;2;0;;"Umido renal 85 g; Crocchette 20";';
const file = { name: 'diario.csv', mimeType: 'text/csv', buffer: Buffer.from(csv.join('\r\n')) };

test('imports a CSV after a preview, and undoes it', async ({ page }) => {
	await page.goto('/settings/import');
	await page.getByLabel('Scegli un file').setInputFiles(file);
	await expect(page.getByText('Giorni nel file: 2, dal 3 feb 2025 al 4 feb 2025.')).toBeVisible();
	await expect(page.getByText('Righe con problemi, che non saranno importate: 2')).toBeVisible();
	await expect(page.getByText('Riga 4, Pipì: numero non valido, “boh”')).toBeVisible();
	await expect(page.getByText('Umido renal 85 g, Crocchette 20 g')).toBeVisible();

	// The preview follows the choice made for a column.
	await page.getByLabel('Colore').selectOption('Nota, con il titolo davanti');
	await expect(page.getByRole('cell', { name: 'Colore: rosso' })).toBeVisible();
	await page.getByRole('button', { name: 'Importa 2 giorni' }).click();
	await expect(page.getByRole('status')).toHaveText('Import completato. Giorni salvati: 2.');

	await page.goto('/?date=2025-02-03');
	await expect(page.getByLabel('Peso')).toHaveValue('4,15');
	await expect(page.getByLabel('Scrivi una nota')).toHaveValue('Colore: rosso');
	await expect(page.getByText('Giornata confermata')).toBeVisible();

	// A second import of the same file finds the days already there and remembers the column.
	await page.goto('/settings/import');
	await page.getByLabel('Scegli un file').setInputFiles(file);
	await expect(page.getByText('Giorni che hanno già dei dati: 2.')).toBeVisible();
	await expect(page.getByLabel('Colore')).toHaveValue('titled_note');
	await expect(page.getByRole('button', { name: /^Importa/ })).toHaveCount(0);

	await page.getByRole('button', { name: 'Annulla import' }).click();
	await expect(page.getByRole('status')).toHaveText('Import annullato.');
	await page.goto('/?date=2025-02-03');
	await expect(page.getByLabel('Peso')).toHaveValue('');
});

test('explains why a file cannot be read', async ({ page }) => {
	await page.goto('/settings/import');
	await page
		.getByLabel('Scegli un file')
		.setInputFiles({ ...file, name: 'old.xls', buffer: Buffer.from('d0cf11e0a1b11ae1', 'hex') });
	await expect(page.getByRole('alert')).toContainText('.xlsx');
});

test('exports text for an assistant, in either language', async ({ page }) => {
	await page.goto('/settings/export');
	const text = page.getByLabel('Testo da esportare');
	await expect(text).toHaveValue(/# Scheda sanitaria: Micio/);
	await page.getByLabel('Lingua').selectOption('en');
	await expect(text).toHaveValue(/# Health record: Micio/);
	await page.getByLabel('Diario').uncheck();
	await expect(text).not.toHaveValue(/## Diary/);

	const download = page.waitForEvent('download');
	await page.getByRole('link', { name: 'Scarica' }).click();
	const saved = readFileSync(await (await download).path(), 'utf8');
	expect(saved).toBe(await text.inputValue());

	await page.getByRole('button', { name: 'Tutto' }).click();
	await expect(page.getByRole('button', { name: 'Tutto' })).toHaveAttribute('aria-pressed', 'true');
});

test('copies the text also where the browser has no clipboard interface', async ({ page }) => {
	await page.addInitScript(() => {
		Object.defineProperty(navigator, 'clipboard', { value: undefined });
	});
	await page.goto('/settings/export');
	await page.getByRole('button', { name: 'Copia' }).click();
	await expect(page.getByRole('button', { name: 'Copiato' })).toBeVisible();
});

test('exports every day and record', async ({ page }) => {
	const days = await page.request.get('/settings/export/days.csv');
	expect(await days.text()).toContain('Data;Pipì;Cacche');
	const data = await (await page.request.get('/settings/export/data.json')).text();
	expect(data).toContain('"Micio"');
	expect(data).not.toContain('Tester');
	expect((await page.request.get('/settings/export/other')).status()).toBe(404);
});
