import { AsyncLocalStorage } from 'node:async_hooks';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeAll, beforeEach, expect, it } from 'vitest';
import { detectDateOrder, guessFields, parseDoses, toDays } from '#lib/domain/import.js';
import { overwriteServerAsyncLocalStorage } from '#lib/paraglide/runtime.js';
import { connect, type Db } from '../db/connect.js';
import { readTables } from '../import/read-table.js';
import * as days from '../services/days.js';
import { saveCondition, savePet, type Pet } from '../services/pets.js';
import * as treatments from '../services/treatments.js';
import { inLanguage } from './language.js';
import { doseText, sections, toMarkdown } from './markdown.js';
import { template, toCsv, toJson } from './tables.js';

const period = { start: '2027-01-10', end: '2027-01-13', today: '2027-01-13' };
let dir: string;
let connection: ReturnType<typeof connect>;
let db: Db;
let pet: Pet;

beforeAll(() => overwriteServerAsyncLocalStorage(new AsyncLocalStorage()));
beforeEach(() => {
	dir = mkdtempSync(join(tmpdir(), 'pet-health-'));
	connection = connect(dir);
	db = connection.db;
	pet = savePet(db, {
		name: 'Micia',
		birthDate: '2016-05-02',
		sex: 'female',
		neutered: true,
		notes: 'Una riga | con barra\nseconda riga'
	});
	saveCondition(db, pet.id, null, {
		name: 'Insufficienza renale',
		status: 'active',
		diagnosedOn: '2025-03-01'
	});
	const id = treatments.saveTreatment(
		db,
		pet.id,
		null,
		{
			name: 'Integratore A',
			kind: 'supplement',
			unit: 'compressa',
			dose: 0.5,
			times: ['08:00'],
			everyDays: 1,
			startDate: '2027-01-10',
			endDate: '2027-01-19',
			notes: null
		},
		period.today
	)!;
	const wet = { food: 'Umido renal', kind: 'wet', grams: 85, moment: 'morning' } as const;
	days.addExtraMeal(db, pet.id, '2027-01-10', wet);
	for (let i = 0; i < 3; i++) days.count(db, pet.id, '2027-01-10', 'pee', 'add');
	days.count(db, pet.id, '2027-01-10', 'poop', 'none');
	days.setWeight(db, pet.id, '2027-01-10', 4200);
	treatments.setDose(db, pet.id, '2027-01-10', id, '08:00', true);
	days.confirmDay(db, pet.id, '2027-01-10');
	treatments.setDose(db, pet.id, '2027-01-12', id, '08:00', false);
	days.setFreeNote(db, pet.id, '2027-01-12', '=1+1');
	days.addEpisode(db, pet.id, '2027-01-12', {
		type: 'vomit',
		time: '07:30',
		severity: 'mild',
		notes: 'schiuma'
	});
});
afterEach(() => {
	connection.client.close();
	rmSync(dir, { recursive: true, force: true });
});

it('writes a record that explains itself, gaps included', () => {
	const text = inLanguage('it', () => toMarkdown(db, pet, period, sections));
	expect(text).toMatchInlineSnapshot(`
		"# Scheda sanitaria: Micia

		Periodo: 2027-01-10 / 2027-01-13. Date AAAA-MM-GG, pesi in kg, cibo in grammi.
		"n.r." = non registrato: il dato manca ed è diverso da 0.
		"Giornata incompleta" = giorno ancora in corso o compilato solo in parte, quindi possono mancare dei dati.
		Dati inseriti a mano dalla famiglia. Non sono una diagnosi.

		## Profilo e malattie

		- Nascita: 2016-05-02 (10 anni)
		- Sesso: Femmina
		- Sterilizzato: Sì
		- Note: Una riga \\| con barra / seconda riga
		- Malattia: Insufficienza renale (attiva, diagnosi 2025-03-01)

		## Cure

		| Medicina | Dose | Dal | Al | Prese | Saltate | n.r. | Note |
		| --- | --- | --- | --- | --- | --- | --- | --- |
		| Integratore A | 0,5 compressa alle 08:00 | 2027-01-10 | 2027-01-19 | 1 | 1 | 1 |  |

		Dosi contate solo nel periodo.

		## Riepilogo

		- Giorni con dati: 2 su 4, di cui completi 1
		- Pipì: media 3 al giorno, minimo 3, massimo 3 (giorni registrati: 1)
		- Cacche: media 0 al giorno, minimo 0, massimo 0 (giorni registrati: 1)
		- Peso: da 4,20 kg (2027-01-10) a 4,20 kg (2027-01-10), misure: 1
		- Episodi: vomito 1

		## Diario

		| Data | Cibo mangiato, o dato se non indicato | Pipì | Cacche | Peso | Medicine | Note ed episodi |
		| --- | --- | --- | --- | --- | --- | --- |
		| 2027-01-10 | Umido renal 85 (mattina) | 3 | 0 | 4,20 | Integratore A 08:00 0,5 compressa |  |
		| 2027-01-11 | n.r. | n.r. | n.r. | n.r. | n.r. | nessun dato |
		| 2027-01-12 | n.r. | n.r. | n.r. | n.r. | Integratore A 08:00, saltata | Vomito, 07:30, lieve, schiuma. =1+1. Giornata incompleta |
		| 2027-01-13 | n.r. | n.r. | n.r. | n.r. | n.r. | nessun dato |
		"
	`);
});

it('writes in English too, and only the chosen sections', () => {
	const text = inLanguage('en', () => toMarkdown(db, pet, period, ['summary']));
	expect(text).toContain('## Summary');
	expect(text).toContain('Weight: from 4.20 kg');
	expect(text).not.toContain('## Diary');
});

it('says so when there is nothing in the period', () => {
	const empty = { ...period, start: '2026-01-01', end: '2026-01-31' };
	const text = inLanguage('it', () => toMarkdown(db, pet, empty, ['treatments', 'diary']));
	expect(text.match(/Nessun dato\./g)).toHaveLength(2);
});

it('writes a CSV that the import reads back', async () => {
	const text = inLanguage('it', () => toCsv(db, pet));
	expect(text).toContain("'=1+1");
	const tables = await readTables(new TextEncoder().encode(text));
	if (typeof tables === 'string') throw new Error(tables);
	const fields = guessFields(tables[0]);
	const read = toDays(tables[0], fields, detectDateOrder([]), period.today);
	expect(read.problems).toEqual([]);
	expect(read.days[0]).toEqual({
		date: '2027-01-10',
		pee: 3,
		poop: 0,
		weight: 4200,
		notes: [],
		meals: [{ food: 'Umido renal', grams: 85 }],
		episodes: [],
		doses: [{ name: 'Integratore A', slot: '08:00', amount: 0.5, unit: 'compressa', taken: true }]
	});
	expect(read.days[1]).toMatchObject({ pee: null, poop: null, episodes: [{ type: 'vomit' }] });
});

it.each(['it', 'en'] as const)(
	'offers a template whose columns are all recognised (%s)',
	(language) => {
		const headers = inLanguage(language, template).replace('\ufeff', '').trim().split(';');
		const fields = guessFields({ name: '', headers, rows: [] });
		expect(fields).toEqual([
			'date',
			'pee',
			'poop',
			'weight',
			'food',
			'episode',
			'episode',
			'episode',
			'episode',
			'notes'
		]);
	}
);

it('exports every record as JSON, without users', () => {
	const data = JSON.parse(toJson(db, pet, '1.0.0')) as Record<string, unknown[]>;
	expect(data.days).toHaveLength(2);
	expect(data.doses).toHaveLength(2);
	expect(data.treatmentSchedules).toHaveLength(1);
	expect(Object.keys(data)).not.toContain('users');
});

it.each(['it', 'en'] as const)(
	'writes large doses so that the import reads them (%s)',
	(language) => {
		const dose = { name: 'A', unit: 'UI', dose: 15000, slot: '08:00', taken: true };
		const text = inLanguage(language, () => doseText(dose));
		expect(parseDoses(text)?.[0].amount).toBe(15000);
	}
);
