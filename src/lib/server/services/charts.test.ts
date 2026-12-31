import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { connect, type Db } from '../db/connect.js';
import { chartData } from './charts.js';
import * as days from './days.js';
import { addNote, findOrAddFood } from './defaults.js';
import { savePet } from './pets.js';
import { saveTreatment, setDose } from './treatments.js';

const TODAY = '2027-01-13'; // a Wednesday
let dir: string;
let connection: ReturnType<typeof connect>;
let db: Db;
let petId: string;
let operation = 0;

const pee = (date: string, count: number) => {
	days.count(db, petId, date, 'pee', 'none', `o${operation++}`);
	for (let i = 0; i < count; i++) days.count(db, petId, date, 'pee', 'add', `o${operation++}`);
};
const chart = (start: string, end = TODAY) => chartData(db, petId, start, end, TODAY);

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

it('shows the values of the diary, with zero apart from missing', () => {
	pee('2027-01-11', 0);
	pee('2027-01-13', 4);
	days.setWeight(db, petId, '2027-01-12', 4150);
	const data = chart('2027-01-10');
	expect(data.pee.values).toEqual([null, 0, null, 4]);
	expect(data.pee.average).toBe(2);
	expect(data.weight).toEqual([null, null, 4150, null]);
	expect(data.poop.values).toEqual([null, null, null, null]);
});

it('uses the days before the period for the first averages', () => {
	for (const date of ['2027-01-07', '2027-01-08', '2027-01-09']) pee(date, 3);
	expect(chart('2027-01-12').pee.moving).toEqual([3, 3]);
});

it('shows long periods by week, as an average of the recorded days', () => {
	pee('2027-01-11', 2);
	pee('2027-01-13', 4);
	const data = chart('2026-06-01');
	expect(data.weekly).toBe(true);
	expect(data.pee.values.at(-1)).toBe(3);
	expect(data.pee.values.at(-2)).toBeNull();
});

it('counts what was eaten, by kind, and what was given when that is not known', () => {
	days.addExtraMeal(db, petId, TODAY, { food: 'Wet', kind: 'wet', grams: 85, moment: null });
	days.addExtraMeal(db, petId, TODAY, { food: 'Dry', kind: 'dry', grams: 30, moment: null });
	const wet = days.getDay(db, petId, TODAY).meals.find((one) => one.food === 'Wet')!;
	days.setMealAmounts(
		db,
		petId,
		TODAY,
		{ mealId: wet.mealId, defaultMealId: null },
		{ gramsOffered: 85, gramsEaten: 60 }
	);
	expect(chart('2027-01-12').food).toEqual([null, [60, 30, 0, 0]]);
});

it('adds up episodes by week and marks the days', () => {
	const episode = { time: null, severity: null, notes: null };
	days.addEpisode(db, petId, '2027-01-10', { ...episode, type: 'vomit' });
	days.addEpisode(db, petId, '2027-01-11', { ...episode, type: 'vomit' });
	days.addEpisode(db, petId, '2027-01-12', { ...episode, type: 'Sneezing' });
	const note = addNote(db, petId, 'Fountain', true).id;
	days.setDefaultNote(db, petId, TODAY, note, true);
	const data = chart('2027-01-09');
	expect(data.episodes).toEqual([
		[1, 0, 0, 0],
		[1, 0, 0, 1]
	]);
	expect(data.marks).toEqual(['none', 'episode', 'episode', 'episode', 'note']);
	expect(data.notes).toEqual([{ text: 'Fountain', count: 1 }]);
});

it('places treatments in the period and counts their doses only inside it', () => {
	const id = saveTreatment(
		db,
		petId,
		null,
		{
			name: 'Antibiotic',
			kind: 'medicine',
			unit: 'ml',
			dose: 1,
			times: ['08:00'],
			everyDays: 1,
			startDate: '2027-01-08',
			endDate: '2027-01-12',
			notes: null
		},
		TODAY
	)!;
	setDose(db, petId, '2027-01-08', id, '08:00', true);
	setDose(db, petId, '2027-01-11', id, '08:00', true);
	setDose(db, petId, '2027-01-12', id, '08:00', false);
	const data = chart('2027-01-10');
	expect(data.bands).toMatchObject([{ from: 0, to: 2 }]);
	expect(data.adherence).toMatchObject([{ taken: 1, skipped: 1, missing: 1, planned: 3 }]);
});

it('groups food by the kind chosen last, also for days that were imported', () => {
	findOrAddFood(db, 'Renal', null);
	days.addExtraMeal(db, petId, '2027-01-12', {
		food: 'Renal',
		kind: 'dry',
		grams: 40,
		moment: null
	});
	expect(chart('2027-01-12').food[0]).toEqual([0, 40, 0, 0]);
	days.addExtraMeal(db, petId, TODAY, { food: 'renal', kind: 'wet', grams: 80, moment: null });
	findOrAddFood(db, 'Renal', null);
	expect(chart('2027-01-12').food).toEqual([
		[40, 0, 0, 0],
		[80, 0, 0, 0]
	]);
});
