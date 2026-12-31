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
	await page.locator('form').getByLabel('Lingua').selectOption('en');
	await expect(text).toHaveValue(/# Health record: Micio/);
	await page.getByLabel('Diario').uncheck();
	await expect(text).not.toHaveValue(/## Diary/);

	const download = page.waitForEvent('download');
	await page.getByRole('link', { name: 'Scarica', exact: true }).click();
	const saved = readFileSync(await (await download).path(), 'utf8');
	expect(saved).toBe(await text.inputValue());

	await page.getByRole('button', { name: 'Tutto' }).click();
	await expect(page.getByRole('button', { name: 'Tutto' })).toHaveAttribute('aria-pressed', 'true');
});

test('downloads a PDF of the chosen months', async ({ page }) => {
	// Two months with data, whatever the other tests have recorded.
	const rows = ['Data;Pipì;Peso', '13/02/2025;3;4,15', '15/03/2025;2;4,20'];
	await page.goto('/settings/import');
	await page.getByLabel('Scegli un file').setInputFiles({
		name: 'mesi.csv',
		mimeType: 'text/csv',
		buffer: Buffer.from(rows.join('\r\n'))
	});
	await page.getByRole('button', { name: 'Importa 2 giorni' }).click();
	await expect(page.getByRole('status')).toHaveText('Import completato. Giorni salvati: 2.');

	await page.goto('/settings/export');
	const months = page.getByRole('group', { name: 'Mesi da includere' });
	await months.getByRole('button', { name: 'Tutti i mesi' }).click();
	await months.getByRole('button', { name: 'Nessuno' }).click();
	await expect(page.getByText('Scegli almeno un mese.')).toBeVisible();
	await months.getByRole('button', { name: 'marzo 2025' }).click();
	await months.getByRole('button', { name: 'febbraio 2025' }).click();
	const waiting = page.waitForEvent('download');
	await page.getByRole('link', { name: 'Scarica PDF' }).click();
	const download = await waiting;
	expect(download.suggestedFilename()).toBe('pet-health-2025-02_2025-03.pdf');
	expect(readFileSync(await download.path(), 'latin1')).toMatch(/^%PDF-/);

	expect((await page.request.get('/settings/export/report.pdf?month=1999-01')).status()).toBe(400);
	await page.goto('/settings/import');
	await page.getByRole('button', { name: 'Annulla import' }).click();
	await expect(page.getByRole('status')).toHaveText('Import annullato.');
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

test('imports past medicines as treatments, completes them and undoes them', async ({ page }) => {
	const rows = [
		'Data;Medicine',
		'10/02/2025;Farmaco A 20:30, fino al 12/02/2025',
		'11/02/2025;Farmaco A 20:30',
		'12/02/2025;Farmaco A 20:30; Farmaco B'
	].map((row) => row.replace('Farmaco A 20:30; Farmaco B', '"Farmaco A 20:30; Farmaco B"'));
	const buffer = Buffer.from(rows.join('\r\n'));
	const choose = async () => {
		await page.goto('/settings/import');
		await page
			.getByLabel('Scegli un file')
			.setInputFiles({ name: 'cure.csv', mimeType: 'text/csv', buffer });
	};
	await choose();
	// A long example must not make the page wider than the phone.
	const extra = await page.evaluate(() => document.body.scrollWidth - innerWidth);
	expect(extra).toBeLessThanOrEqual(0);
	await expect(
		page.getByText('Farmaco A: nuova cura. Dal 10 feb 2025 al 12 feb 2025. Dosi: 3.')
	).toBeVisible();
	await page.getByRole('button', { name: 'Importa 3 giorni' }).click();
	await expect(page.getByRole('status')).toHaveText('Import completato. Giorni salvati: 3.');

	await page.goto('/?date=2025-02-12');
	await expect(page.getByText('20:30, dose non indicata')).toBeVisible();
	await expect(page.getByText('ora e dose non indicate')).toBeVisible();
	// A dose without a time can still be changed with a tap.
	const unknown = page.getByRole('button', { name: 'Farmaco B', exact: true });
	await unknown.click();
	await expect(unknown).toHaveAttribute('aria-pressed', 'false');
	await unknown.click();
	await expect(unknown).toHaveAttribute('aria-pressed', 'true');
	await expect(page.getByText('Modifiche da inviare')).toHaveCount(0);

	// The dose can stay unknown, or be added later for the doses already there.
	await page.goto('/treatments');
	await page.getByRole('button', { name: 'Modifica: Farmaco A' }).click();
	await page.getByRole('button', { name: 'Salva' }).click();
	await expect(page.getByRole('button', { name: 'Salva' })).toHaveCount(0);
	await page.getByRole('button', { name: 'Modifica: Farmaco A' }).click();
	await page.getByLabel('Dose').fill('0,5');
	await page.getByLabel('Unità').fill('ml');
	await page.getByRole('button', { name: 'Salva' }).click();
	await expect(page.getByText('0,5 ml · 20:30')).toBeVisible();
	await page.goto('/?date=2025-02-10');
	await expect(page.getByText('20:30, 0,5 ml')).toBeVisible();

	await choose();
	await expect(page.getByText(/^Giorni con medicine che resteranno fuori.*: 3\./)).toBeVisible();
	await page.getByRole('button', { name: 'Annulla import' }).click();
	await expect(page.getByRole('status')).toHaveText('Import annullato.');
	await page.goto('/treatments');
	await expect(page.getByText('Farmaco')).toHaveCount(0);
});
