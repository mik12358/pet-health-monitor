import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import type { ImportedDay } from '#lib/domain/import.js';
import { connect, type Db } from '../db/connect.js';
import {
	day,
	dayNote,
	doseLog,
	episode,
	food,
	meal,
	medication,
	treatment,
	treatmentSchedule
} from '../db/schema.js';
import * as days from '../services/days.js';
import * as treatments from '../services/treatments.js';
import { addDays } from '#lib/domain/dates.js';
import { addMeal } from '../services/defaults.js';
import { savePet } from '../services/pets.js';
import * as imports from './save.js';

const OLD = '2027-01-10';
const NEW = '2027-01-11';
const TODAY = '2027-03-10';
const source = { fileName: 'diary.csv', mapping: { Data: 'date' } };
const imported = (date: string, more: Partial<ImportedDay> = {}): ImportedDay => ({
	date,
	pee: 5,
	poop: 2,
	weight: null,
	notes: ['from file'],
	meals: [{ food: 'Tuna', grams: 50 }],
	episodes: [{ type: 'vomit', time: null, notes: null }],
	doses: [],
	...more
});

let dir: string;
let connection: ReturnType<typeof connect>;
let db: Db;
let petId: string;

beforeEach(() => {
	dir = mkdtempSync(join(tmpdir(), 'pet-health-'));
	connection = connect(dir);
	db = connection.db;
	petId = savePet(db, { name: 'Micia' }).id;
	days.count(db, petId, OLD, 'pee', 'add');
	days.setWeight(db, petId, OLD, 4000);
	days.addExtraMeal(db, petId, OLD, { food: 'Wet', kind: 'wet', grams: 80, moment: null });
});
afterEach(() => {
	connection.client.close();
	rmSync(dir, { recursive: true, force: true });
});

const run = (policy: imports.Policy, list = [imported(OLD), imported(NEW)]) =>
	imports.saveImport(db, petId, source, list, policy, TODAY);
const view = (date: string) => {
	const { pee, poop, weight, freeNote, meals, episodes } = days.getDay(db, petId, date);
	return {
		pee,
		poop,
		weight,
		freeNote,
		meals: meals.map((m) => m.food),
		episodes: episodes.length
	};
};
const everything = () =>
	[day, meal, episode, food, dayNote, medication, treatment, treatmentSchedule, doseLog].map(
		(table) => db.select().from(table).all()
	);

it('leaves days that hold something alone when asked to skip them', () => {
	const before = view(OLD);
	expect(run('skip')).toEqual({ days: 1 });
	expect(view(OLD)).toEqual(before);
	expect(view(NEW)).toEqual({
		pee: 5,
		poop: 2,
		weight: null,
		freeNote: 'from file',
		meals: ['Tuna'],
		episodes: 1
	});
	expect(days.getDay(db, petId, NEW).confirmed).toBe(true);
});

it('fills in only what is missing', () => {
	run('complete');
	expect(view(OLD)).toEqual({
		pee: 1,
		poop: 2,
		weight: 4000,
		freeNote: 'from file',
		meals: ['Wet'],
		episodes: 1
	});
	expect(days.getDay(db, petId, OLD).confirmed).toBe(false);
});

it('replaces what the file holds, and an empty cell erases nothing', () => {
	run('replace');
	expect(view(OLD)).toMatchObject({ pee: 5, weight: 4000, meals: ['Tuna'] });
});

it.each(['skip', 'complete', 'replace'] as const)('can be undone completely (%s)', (policy) => {
	const before = everything();
	run(policy);
	const id = imports.lastImport(db, petId)!.id;
	expect(everything()).not.toEqual(before);
	expect(imports.undoImport(db, petId, id)).toBe(true);
	expect(everything()).toEqual(before);
	expect(imports.undoImport(db, petId, id)).toBe(false);
});

it('keeps a value changed by hand after the import', () => {
	run('replace');
	days.setWeight(db, petId, NEW, 4100);
	days.setFreeNote(db, petId, OLD, 'mine');
	imports.undoImport(db, petId, imports.lastImport(db, petId)!.id);
	expect(view(NEW)).toMatchObject({ pee: null, weight: 4100 });
	expect(view(OLD)).toMatchObject({ pee: 1, freeNote: 'mine' });
});

it('undoes only the latest import, and remembers the columns', () => {
	run('skip');
	const first = imports.lastImport(db, petId)!.id;
	imports.saveImport(
		db,
		petId,
		{ ...source, mapping: { Data: 'date', X: 'notes' } },
		[],
		'skip',
		TODAY
	);
	expect(imports.undoImport(db, petId, first)).toBe(false);
	expect(imports.knownMapping(db, petId)).toEqual({ Data: 'date', X: 'notes' });
});

it('saves nothing when a day fails', () => {
	const before = everything();
	expect(() => run('replace', [imported(NEW), imported('2027-01-12', { pee: -1 })])).toThrow();
	expect(everything()).toEqual(before);
	expect(imports.listImports(db, petId)).toEqual([]);
});

/** Farmaco A for 10 days, 2 without, 5 more, a month without and 8 more. Then Farmaco B. */
function diary() {
	const gaps = [
		['Farmaco A', 10],
		[null, 2],
		['Farmaco A', 5],
		[null, 30],
		['Farmaco A', 8],
		['Farmaco B', 4]
	] as const;
	const names = gaps.flatMap(([name, days]) => Array.from({ length: days }, () => name));
	return names.map((name, i) =>
		imported(addDays('2027-01-11', i), {
			doses: name ? [{ name, slot: '', amount: null, unit: null, taken: true }] : []
		})
	);
}
const cycles = () =>
	treatments
		.overview(db, petId, TODAY)
		.map((t) => [t.name, t.startDate, t.endDate, t.taken, t.missing]);

it('turns the medicines of a diary into treatments, and undoes them', () => {
	const before = everything();
	run('skip', diary());
	expect(cycles()).toEqual([
		['Farmaco A', '2027-01-11', '2027-01-27', 15, 2],
		['Farmaco A', '2027-02-27', '2027-03-06', 8, 0],
		['Farmaco B', '2027-03-07', null, 4, 0]
	]);
	expect(days.getDay(db, petId, '2027-01-11').doses).toMatchObject([
		{ name: 'Farmaco A', slot: '', dose: 0, state: 'recorded' }
	]);
	imports.undoImport(db, petId, imports.lastImport(db, petId)!.id);
	expect(everything()).toEqual(before);
});

it('never overlaps a treatment that is in the app, nor repeats its doses', () => {
	const plan = { kind: 'medicine', unit: 'ml', dose: 1, times: ['08:00'], everyDays: 1 } as const;
	const start = '2027-03-08';
	const fields = { ...plan, times: ['08:00'], name: 'farmaco b', startDate: start, endDate: null };
	const id = treatments.saveTreatment(db, petId, null, { ...fields, notes: null }, TODAY)!;
	treatments.setDose(db, petId, '2027-03-09', id, '08:00', false);
	days.setWeight(db, petId, '2027-03-09', 4100);
	const before = everything();
	run('complete', diary());
	expect(cycles().slice(2)).toEqual([
		['farmaco b', '2027-03-07', '2027-03-07', 1, 0],
		['farmaco b', '2027-03-08', null, 2, 0]
	]);
	expect(days.getDay(db, petId, '2027-03-09').doses[0].state).toBe('skipped');
	imports.undoImport(db, petId, imports.lastImport(db, petId)!.id);
	expect(everything()).toEqual(before);
});

it('lets the time and the dose be added later, for the doses already there too', () => {
	run('skip', diary());
	const [first] = treatments.overview(db, petId, TODAY);
	const { name, kind, everyDays, startDate, endDate, notes } = first;
	const fields = { name, kind, everyDays, startDate, endDate, notes };
	const plan = { unit: 'ml', dose: 0.5, times: ['09:00', '21:00'] };
	treatments.saveTreatment(db, petId, first.id, { ...fields, ...plan }, TODAY);
	expect(days.getDay(db, petId, '2027-01-11').doses).toMatchObject([
		{ slot: '09:00', dose: 0.5, unit: 'ml', state: 'recorded' },
		{ slot: '21:00', state: 'off' }
	]);
	expect(treatments.overview(db, petId, TODAY)[0]).toMatchObject({ taken: 15, missing: 19 });

	// Undoing still removes what came from the file, and what was recorded by hand stays.
	treatments.setDose(db, petId, '2027-01-11', first.id, '21:00', true);
	imports.undoImport(db, petId, imports.lastImport(db, petId)!.id);
	expect(cycles()).toMatchObject([['Farmaco A', '2027-01-11', '2027-01-27', 1, 33]]);
});

it('plans the rest of a treatment whose end the file says', () => {
	const list = diary();
	const last = list[list.length - 1];
	last.doses[0].slot = '08:30';
	last.doses[0].until = '2027-03-16';
	run('skip', list);
	expect(cycles().at(-1)).toEqual(['Farmaco B', '2027-03-07', '2027-03-16', 4, 0]);
	// The days to come are planned, and nothing is recorded in them.
	expect(days.getDay(db, petId, '2027-03-11').doses).toMatchObject([{ state: 'suggested' }]);
	expect(days.getDay(db, petId, '2027-03-17').doses).toEqual([]);
});

it('knows how a treatment ends also when the last day is left as it is', () => {
	const list = diary();
	const last = list[list.length - 1];
	days.setWeight(db, petId, last.date, 4100);
	run('skip', list);
	expect(cycles().at(-1)).toEqual(['Farmaco B', '2027-03-07', null, 3, 0]);
	imports.undoImport(db, petId, imports.lastImport(db, petId)!.id);
	last.doses[0].until = '2027-03-16';
	run('skip', list);
	expect(cycles().at(-1)).toEqual(['Farmaco B', '2027-03-07', '2027-03-16', 3, 0]);
});

it('does not add the usual meals to those of the file when the day ends', () => {
	const usual = { food: 'Usual', kind: 'wet', grams: 80, moment: '08:00', startsOn: true } as const;
	addMeal(db, petId, usual);
	days.count(db, petId, TODAY, 'pee', 'add');
	days.touch(db, petId, TODAY, TODAY);
	const before = everything();
	run('complete', [imported(TODAY)]);
	const id = imports.lastImport(db, petId)!.id;
	imports.undoImport(db, petId, id);
	expect(everything()).toEqual(before);

	run('complete', [imported(TODAY)]);
	days.closeDays(db, addDays(TODAY, 1));
	const given = days.getDay(db, petId, TODAY).meals.filter(({ state }) => state === 'recorded');
	expect(given.map((m) => m.food)).toEqual(['Tuna']);
});

it('keeps an imported day that holds something added by hand', () => {
	run('skip', [imported(NEW)]);
	days.addEpisode(db, petId, NEW, { type: 'vomit', time: '05:00', severity: null, notes: null });
	imports.undoImport(db, petId, imports.lastImport(db, petId)!.id);
	expect(view(NEW)).toMatchObject({ pee: null, freeNote: '', meals: [], episodes: 1 });
	expect(days.getDay(db, petId, NEW).confirmed).toBe(true);
});

it('ends a treatment before the next one of the same medicine', () => {
	const dose = { name: 'A', slot: '08:00', amount: 1, unit: 'ml', taken: true };
	run('skip', [
		imported('2027-01-01', { doses: [{ ...dose, until: '2027-02-28' }] }),
		imported('2027-02-01', { doses: [dose] })
	]);
	const list = treatments.overview(db, petId, TODAY);
	expect(list.map(({ startDate, endDate }) => [startDate, endDate])).toEqual([
		['2027-01-01', '2027-01-31'],
		['2027-02-01', '2027-02-28']
	]);
});
