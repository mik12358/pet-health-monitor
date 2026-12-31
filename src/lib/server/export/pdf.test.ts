import { AsyncLocalStorage } from 'node:async_hooks';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeAll, beforeEach, expect, it } from 'vitest';
import { daysOf } from '#lib/domain/charts.js';
import { overwriteServerAsyncLocalStorage } from '#lib/paraglide/runtime.js';
import { connect, type Db } from '../db/connect.js';
import * as days from '../services/days.js';
import { savePet, type Pet } from '../services/pets.js';
import * as treatments from '../services/treatments.js';
import { inLanguage } from './language.js';
import { pdfOptions } from './options.js';
import { medicinesOf, report, toPdf } from './pdf.js';
import { recordedDays } from '../services/history.js';

const today = '2027-03-20';
let dir: string;
let connection: ReturnType<typeof connect>;
let db: Db;
let pet: Pet;

beforeAll(() => overwriteServerAsyncLocalStorage(new AsyncLocalStorage()));
// Invented data: January to March 2027, with a gap in every month.
beforeEach(() => {
	dir = mkdtempSync(join(tmpdir(), 'pet-health-'));
	connection = connect(dir);
	db = connection.db;
	pet = savePet(db, {
		name: 'Micia',
		birthDate: '2016-05-02',
		sex: 'female',
		neutered: true,
		notes: null
	});
	const plan = { kind: 'medicine', unit: 'compressa', dose: 0.5, everyDays: 1 } as const;
	const id = treatments.saveTreatment(
		db,
		pet.id,
		null,
		{
			...plan,
			name: 'Farmaco A',
			times: ['08:00', '20:30'],
			startDate: '2027-01-05',
			endDate: '2027-02-20',
			notes: 'Con il cibo'
		},
		today
	)!;
	for (const [i, date] of daysOf('2027-01-01', today).entries()) {
		if (i % 13 === 5) continue;
		for (let n = 0; n < 2 + (i % 3); n++) days.count(db, pet.id, date, 'pee', 'add');
		days.count(db, pet.id, date, 'poop', i % 4 ? 'add' : 'none');
		const meal = { food: 'Umido renal', kind: 'wet', grams: 70 + (i % 5) * 10 } as const;
		days.addExtraMeal(db, pet.id, date, { ...meal, moment: '07:30' });
		const dry = { food: 'Crocchette', kind: 'dry', grams: 15, moment: '19:00' } as const;
		if (i % 2) days.addExtraMeal(db, pet.id, date, dry);
		if (i % 7 === 0) days.setWeight(db, pet.id, date, 4200 + i * 3);
		treatments.setDose(db, pet.id, date, id, '08:00', true);
		treatments.setDose(db, pet.id, date, id, '20:30', i % 6 !== 0);
		if (i % 10 === 3)
			days.setFreeNote(db, pet.id, date, 'Farmaci e integratori: Sciroppo B\nGioca');
		const vomit = { type: 'vomit', time: '05:00', severity: 'mild', notes: 'pelo' } as const;
		if (i % 9 === 4) days.addEpisode(db, pet.id, date, vomit);
		if (date < today) days.confirmDay(db, pet.id, date);
	}
});
afterEach(() => {
	connection.client.close();
	rmSync(dir, { recursive: true, force: true });
});

it('makes a PDF', async () => {
	const pdf = await toPdf(db, pet, ['2027-01', '2027-02', '2027-03'], today, 'it');
	expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
	if (process.env.SAVE_PDF) writeFileSync(process.env.SAVE_PDF, pdf);
});

it('lists the medicines of each day, only for the chosen months', () => {
	const text = JSON.stringify(
		inLanguage('it', () => report(db, pet, ['2027-01', '2027-03'], today))
	);
	expect(text).toContain('Farmaco A 08:00 0,5 compressa');
	expect(text).toContain('Farmaco A 20:30, saltata');
	expect(text).toContain('Sciroppo B (dalle note)');
	expect(text).toContain('Confronto tra i mesi');
	expect(text).toContain('Marzo 2027');
	expect(text).not.toContain('Febbraio 2027');
	expect(text).not.toContain('var(--');
});

it('writes in English too', () => {
	const text = JSON.stringify(inLanguage('en', () => report(db, pet, ['2027-01'], today)));
	expect(text).toContain('Day by day');
	expect(text).toContain('skipped');
	expect(text).not.toContain('Month by month');
});

it('moves only the lines about medicines out of the notes', () => {
	const date = '2027-01-04';
	const [day] = recordedDays(db, pet.id, date, date);
	const read = (freeNote: string) =>
		inLanguage('it', () => medicinesOf({ ...day, doses: [], notes: ['Tranquilla'], freeNote }));
	expect(read('Terapia: Gocce C, 2 ml\nMangia: poco')).toEqual({
		medicines: ['Gocce C, 2 ml (dalle note)'],
		notes: ['Tranquilla', 'Mangia: poco']
	});
	for (const note of ['Data la medicina alle 10:30', 'Medicina rifiutata: vomito']) {
		expect(read(note)).toEqual({ medicines: [], notes: ['Tranquilla', note] });
	}
});

it('accepts only months that hold something', () => {
	const params = new URLSearchParams(
		'month=2027-03&month=2027-01&month=2026-01&month=x&language=en'
	);
	expect(pdfOptions(db, pet.id, params, today)).toEqual({
		months: ['2027-01', '2027-03'],
		language: 'en'
	});
});

it('says every dose that was in force in the chosen months, and before the first edit', () => {
	const plan = { name: 'Farmaco C', kind: 'medicine', unit: 'UI', times: ['08:00'] } as const;
	const more = { ...plan, times: ['08:00'], everyDays: 1, endDate: null, notes: null };
	const add = { ...more, dose: 1500, startDate: '2027-01-10' };
	const id = treatments.saveTreatment(db, pet.id, null, add, today)!;
	treatments.setDose(db, pet.id, '2027-01-12', id, '08:00', true);
	const edited = { ...add, dose: 2, startDate: '2026-12-20' };
	treatments.saveTreatment(db, pet.id, id, edited, '2027-01-15');
	const plans = (months: string[]) => JSON.stringify(report(db, pet, months, today).content);
	expect(plans(['2027-01', '2027-02'])).toMatch(/1500 UI alle 08:00; dal [^"]+ 2 UI alle 08:00/);
	expect(plans(['2027-02'])).not.toContain('1500 UI alle');
	expect(plans(['2026-12'])).toContain('1500 UI alle');
});
