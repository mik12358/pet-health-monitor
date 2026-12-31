import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { applyRecord, type RecordAction } from '#lib/domain/records.js';
import { connect, type Db } from '../db/connect.js';
import { getDay } from './days.js';
import { addMeal, addNote, editMeal } from './defaults.js';
import { savePet } from './pets.js';
import { save } from './records.js';
import { saveTreatment, setTreatmentStartsOn } from './treatments.js';

const TODAY = '2027-01-13';
let dir: string;
let connection: ReturnType<typeof connect>;
let db: Db;
let petId: string;
let made = 0;

const record = (action: RecordAction, fields: Record<string, string> = {}) => ({
	id: `record-${String(made++).padStart(3, '0')}`,
	date: TODAY,
	action,
	fields
});

beforeEach(() => {
	dir = mkdtempSync(join(tmpdir(), 'pet-health-'));
	connection = connect(dir);
	db = connection.db;
	petId = savePet(db, { name: 'Micia' }).id;
});
afterEach(() => {
	connection.client.close();
	rmSync(dir, { recursive: true, force: true });
});

it('shows offline exactly what the server will save, for every action', () => {
	const wet = { food: 'Wet', kind: 'wet' as const, grams: 85, moment: 'morning' };
	const meal = addMeal(db, petId, { ...wet, startsOn: true }).id;
	addMeal(db, petId, { ...wet, food: 'Dry', kind: 'dry', moment: 'evening', startsOn: true });
	const note = addNote(db, petId, 'Fountain', true).id;
	addNote(db, petId, 'Played', false);
	const treatment = (name: string) =>
		saveTreatment(
			db,
			petId,
			null,
			{
				name,
				kind: 'medicine',
				unit: 'ml',
				dose: 1,
				times: ['08:00', '20:00'],
				everyDays: 1,
				startDate: '2027-01-10',
				endDate: null,
				notes: null
			},
			TODAY
		)!;
	const daily = treatment('Daily');
	const sometimes = treatment('Sometimes');
	setTreatmentStartsOn(db, petId, sometimes, false);

	const snack = record('extraMeal', { food: 'Tuna', kind: 'treat', grams: '12,5', moment: '' });
	const vomit = record('episode', { type: 'vomit', time: '07:15', severity: 'mild', notes: '' });
	const records = [
		record('count', { counter: 'pee', tap: 'add' }),
		record('count', { counter: 'pee', tap: 'add' }),
		record('count', { counter: 'pee', tap: 'remove' }),
		record('count', { counter: 'poop', tap: 'none' }),
		record('meal', { id: meal, on: 'false' }),
		record('amounts', { mealId: '', defaultMealId: meal, offered: '80', eaten: '61,5' }),
		snack,
		record('amounts', { mealId: snack.id, defaultMealId: '', offered: '10', eaten: '' }),
		record('dose', { id: daily, slot: '08:00', on: 'false' }),
		record('dose', { id: sometimes, slot: '08:00', on: 'true' }),
		record('dose', { id: sometimes, slot: '08:00', on: 'false' }),
		record('weight', { weight: '4,2' }),
		record('note', { id: note, on: 'false' }),
		record('freeNote', { text: ' Slept a lot ' }),
		vomit,
		record('confirm'),
		record('removeEpisode', { id: vomit.id }),
		record('removeMeal', { mealId: snack.id }),
		record('weight', { weight: '' })
	];
	let offline = getDay(db, petId, TODAY);
	for (const one of records) {
		offline = applyRecord(offline, one);
		expect(save(db, petId, one)).toBeNull();
		expect(getDay(db, petId, TODAY), one.action).toEqual({
			...offline,
			// The id of a saved row is the only thing that a phone can't know.
			meals: offline.meals.map((shown) => ({
				...shown,
				mealId: expect.toBeOneOf([null, expect.any(String)]) as string
			}))
		});
	}
});

it('saves a record once, however many times it comes', () => {
	const tap = record('count', { counter: 'pee', tap: 'add' });
	const tuna = record('extraMeal', { food: 'Tuna', kind: 'wet', grams: '20', moment: '' });
	const vomit = record('episode', { type: 'vomit', time: '', severity: '', notes: '' });
	for (const one of [tap, tuna, vomit, tap, vomit, tuna, tap]) save(db, petId, one);
	const day = getDay(db, petId, TODAY);
	expect(day.pee).toBe(1);
	expect(day.meals).toHaveLength(1);
	expect(day.episodes).toHaveLength(1);
});

it('refuses a wrong value and saves nothing', () => {
	expect(save(db, petId, record('weight', { weight: '420' }))).toMatchObject({ field: 'weight' });
	expect(getDay(db, petId, TODAY).weight).toBeNull();
});

it('says when an item is no longer there, instead of losing the change', () => {
	const fields = { food: 'Wet', kind: 'wet' as const, grams: 85, moment: null };
	const old = addMeal(db, petId, { ...fields, startsOn: true }).id;
	editMeal(db, petId, old, { ...fields, grams: 90 }, TODAY);
	expect(save(db, petId, record('meal', { id: old, on: 'false' }))).not.toBeNull();
	expect(save(db, petId, record('note', { id: 'gone', on: 'true' }))).not.toBeNull();
	expect(save(db, petId, record('dose', { id: 'gone', slot: '08:00', on: 'true' }))).not.toBeNull();
	const amounts = { mealId: 'gone', defaultMealId: '', offered: '10', eaten: '' };
	expect(save(db, petId, record('amounts', amounts))).not.toBeNull();
});

it('accepts a time for a meal, and the times of day that an older page still sends', () => {
	const tuna = (moment: string) =>
		save(db, petId, record('extraMeal', { food: 'Tuna', kind: 'wet', grams: '20', moment }));
	expect(tuna('07:45')).toBeNull();
	expect(tuna('evening')).toBeNull();
	expect(tuna('25:00')).not.toBeNull();
	expect(getDay(db, petId, TODAY).meals.map((m) => m.moment)).toEqual(['07:45', 'evening']);
});
