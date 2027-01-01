import { expect, test, type Page } from '@playwright/test';

const pressed = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const counter = (page: Page, name: string) => page.getByRole('region', { name });
const saved = (page: Page, action: string) =>
	page.waitForResponse(
		(r) =>
			r.url().endsWith('/api/record') &&
			r.ok() &&
			(r.request().postDataJSON() as { action: string }).action === action
	);

test('records a whole day and keeps it', async ({ page }) => {
	await page.goto('/');
	await expect(pressed(page, 'Umido pollo, 08:00')).toHaveAttribute('aria-pressed', 'true');
	await expect(pressed(page, 'Snack dentale, 16:00')).toHaveAttribute('aria-pressed', 'false');
	await expect(page.getByText('Se oggi registri almeno una cosa')).toBeVisible();

	await pressed(page, 'Crocchette, 19:30').click();
	await expect(pressed(page, 'Crocchette, 19:30')).toHaveAttribute('aria-pressed', 'false');

	const pee = counter(page, 'Pipì');
	for (let i = 0; i < 3; i++) await pee.getByRole('button', { name: 'Aggiungi' }).click();
	await pee.getByRole('button', { name: 'Togli' }).click();
	await expect(pee.getByRole('status')).toHaveText('2');
	await counter(page, 'Cacche').getByRole('button', { name: 'Segna nessuna' }).click();
	await expect(counter(page, 'Cacche').getByRole('status')).toHaveText('0');

	await page.getByRole('button', { name: /Modifica quantità di Umido pollo/ }).click();
	await page.getByLabel('Grammi mangiati').fill('70');
	await page.getByRole('button', { name: 'Salva' }).click();
	await expect(page.getByText('mangiati 70 g su 85')).toBeVisible();

	const weight = saved(page, 'weight');
	await page.getByLabel('Peso').fill('4,2');
	await page.getByLabel('Scrivi una nota').click(); // leaving the field saves it
	await weight;
	const note = saved(page, 'freeNote');
	await page.getByLabel('Scrivi una nota').fill('Ha dormito molto');
	await note;

	await page.getByRole('button', { name: 'Aggiungi un episodio' }).click();
	await page.getByLabel('Ora').fill('07:15');
	await page.getByLabel('Intensità').selectOption('Lieve');
	await page.getByRole('button', { name: 'Salva' }).click();
	await expect(page.getByText('07:15, Lieve')).toBeVisible();
	await expect(page.getByRole('button', { name: 'Aggiungi un episodio' })).toBeFocused();

	// One tap records a default episode, and its details can follow.
	await page.getByRole('button', { name: 'Registra: Starnuti' }).click();
	await page.getByRole('button', { name: /^Modifica: Starnuti \d\d:\d\d$/ }).click();
	await page.getByLabel('Intensità').selectOption('Lieve');
	await page.getByPlaceholder('Facoltativo').last().fill('tre di fila');
	await page.getByRole('button', { name: 'Salva' }).click();
	await expect(page.getByText(/^\d\d:\d\d, Lieve, tre di fila$/)).toBeVisible();
	await expect(page.getByText('Modifiche da inviare')).toHaveCount(0);

	await page.reload();
	await expect(page.getByText(/^\d\d:\d\d, Lieve, tre di fila$/)).toBeVisible();
	await expect(pressed(page, 'Umido pollo, 08:00')).toHaveAttribute('aria-pressed', 'true');
	await expect(pressed(page, 'Crocchette, 19:30')).toHaveAttribute('aria-pressed', 'false');
	await expect(pressed(page, 'Fontanella pulita')).toHaveAttribute('aria-pressed', 'true');
	await expect(pee.getByRole('status')).toHaveText('2');
	await expect(counter(page, 'Cacche').getByRole('status')).toHaveText('0');
	await expect(page.getByLabel('Peso')).toHaveValue('4,20');
	await expect(page.getByLabel('Scrivi una nota')).toHaveValue('Ha dormito molto');
});

test('shows medicines, pee, poop, weight and notes before the meals', async ({ page }) => {
	await page.goto('/');
	await expect(page.locator('main .heading')).toHaveText([
		'Medicine e integratori',
		'Pipì',
		'Cacche',
		'Peso',
		'Note ed episodi',
		'Pasti'
	]);
});

test('fills in an earlier day and never a future one', async ({ page }) => {
	await page.goto('/');
	await expect(page.getByRole('link', { name: 'Giorno successivo' })).toHaveCount(0);
	await page.getByRole('link', { name: 'Giorno precedente' }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ieri');
	await expect(counter(page, 'Pipì').getByRole('status')).toHaveText('–');

	await page.getByRole('button', { name: 'Aggiungi pasto' }).click();
	await page.getByLabel('Nome del cibo').fill('Tonno');
	await page.getByLabel('Grammi').fill('20');
	await page.getByRole('button', { name: 'Salva' }).click();
	await expect(page.getByText('Tonno', { exact: true })).toBeVisible();
	// That day is over, so the first change completes it with its defaults.
	await expect(page.getByText('Tutto si salva da solo.')).toBeVisible();
	await expect(page.getByText('Appena registri qualcosa')).toHaveCount(0);

	await page.getByRole('link', { name: 'Giorno successivo' }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Oggi');
	await expect(page.getByText('Tonno', { exact: true })).toHaveCount(0);

	await page.goto('/?date=2999-01-01');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Oggi');
});

test('keeps taps made without a connection and sends them once', async ({ page, context }) => {
	await page.goto('/');
	await page.getByRole('link', { name: 'Giorno precedente' }).click();
	const poop = counter(page, 'Cacche');
	await expect(poop.getByRole('status')).toHaveText('–');

	await context.setOffline(true);
	await poop.getByRole('button', { name: 'Aggiungi' }).click();
	await expect(page.getByText('Modifiche da inviare: 1.')).toBeVisible();
	await expect(poop.getByRole('status')).toHaveText('1');

	await context.setOffline(false);
	await expect(page.getByText('Modifiche da inviare')).toHaveCount(0); // sent without a tap
	await page.reload();
	await expect(poop.getByRole('status')).toHaveText('1');
});

test('explains a weight that makes no sense', async ({ page }) => {
	await page.goto('/');
	await page.getByLabel('Peso').fill('420');
	await page.getByLabel('Peso').press('Enter');
	await expect(page.getByRole('alert')).toContainText('4,20');
});

test('shows two columns on a computer', async ({ page }) => {
	await page.setViewportSize({ width: 1440, height: 900 });
	await page.goto('/');
	const meals = await page.getByRole('heading', { name: 'Pasti' }).boundingBox();
	const medicines = await page
		.getByRole('heading', { name: 'Medicine e integratori' })
		.boundingBox();
	expect(meals!.x).toBeGreaterThan(medicines!.x + 300);
	expect(Math.abs(meals!.y - medicines!.y)).toBeLessThan(20);
});

test('shows what is wrong only where it is wrong', async ({ page }) => {
	await page.goto('/');
	await page.getByRole('button', { name: /Modifica quantità di Umido pollo/ }).click();
	await page.getByLabel('Grammi mangiati').fill('abc');
	await page.getByRole('button', { name: 'Salva' }).click();
	await expect(page.getByRole('alert')).toHaveCount(1);
	await page.getByRole('button', { name: /Modifica quantità di Crocchette/ }).click();
	await expect(page.getByRole('alert')).toHaveCount(0);

	// A wrong weight is not saved, so it keeps its message whatever else is opened.
	await page.getByLabel('Peso').fill('420');
	await page.getByLabel('Peso').press('Enter');
	await page.getByRole('button', { name: /Modifica quantità di Umido pollo/ }).click();
	await expect(page.getByRole('alert')).toHaveCount(1);
	await expect(page.getByLabel('Peso')).toHaveValue('420');

	await page.goto('/treatments');
	await page.getByRole('button', { name: 'Aggiungi cura' }).click();
	await page.getByLabel('Nome').fill('Prova');
	await page.getByLabel('Unità').fill('ml');
	await page.getByLabel('Dose').fill('abc');
	await page.getByRole('button', { name: 'Salva' }).click();
	await expect(page.getByRole('alert')).toHaveCount(1);
	await page.getByRole('button', { name: 'Annulla' }).click();
	await page.getByRole('button', { name: 'Aggiungi cura' }).click();
	await expect(page.getByRole('alert')).toHaveCount(0);
});
