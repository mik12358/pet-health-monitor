import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import type { ImportedDay } from '#lib/domain/import.js';
import { connect, type Db } from '../db/connect.js';
import { day, dayNote, episode, food, meal } from '../db/schema.js';
import * as days from '../services/days.js';
import { savePet } from '../services/pets.js';
import * as imports from './save.js';

const OLD = '2027-01-10';
const NEW = '2027-01-11';
const source = { fileName: 'diary.csv', mapping: { Data: 'date' } };
const imported = (date: string, more: Partial<ImportedDay> = {}): ImportedDay => ({
	date,
	pee: 5,
	poop: 2,
	weight: null,
	notes: ['from file'],
	meals: [{ food: 'Tuna', grams: 50 }],
	episodes: [{ type: 'vomit', notes: null }],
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
	days.count(db, petId, OLD, 'pee', 'add', 'operation');
	days.setWeight(db, petId, OLD, 4000);
	days.addExtraMeal(db, petId, OLD, { food: 'Wet', kind: 'wet', grams: 80, moment: null });
});
afterEach(() => {
	connection.client.close();
	rmSync(dir, { recursive: true, force: true });
});

const run = (policy: imports.Policy, list = [imported(OLD), imported(NEW)]) =>
	imports.saveImport(db, petId, source, list, policy);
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
	[day, meal, episode, food, dayNote].map((table) => db.select().from(table).all());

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
	imports.saveImport(db, petId, { ...source, mapping: { Data: 'date', X: 'notes' } }, [], 'skip');
	expect(imports.undoImport(db, petId, first)).toBe(false);
	expect(imports.knownMapping(db, petId)).toEqual({ Data: 'date', X: 'notes' });
});

it('saves nothing when a day fails', () => {
	const before = everything();
	expect(() => run('replace', [imported(NEW), imported('2027-01-12', { pee: -1 })])).toThrow();
	expect(everything()).toEqual(before);
	expect(imports.listImports(db, petId)).toEqual([]);
});
