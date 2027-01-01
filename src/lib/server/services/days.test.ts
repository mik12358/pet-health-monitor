import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { connect, type Db } from '../db/connect.js';
import { meal } from '../db/schema.js';
import * as days from './days.js';
import * as defaults from './defaults.js';
import { savePet } from './pets.js';

const YESTERDAY = '2027-01-09';
const TODAY = '2027-01-10';

let dir: string;
let connection: ReturnType<typeof connect>;
let db: Db;
let petId: string;
let wet: string;
let dry: string;

beforeEach(() => {
	dir = mkdtempSync(join(tmpdir(), 'pet-health-'));
	connection = connect(dir);
	db = connection.db;
	petId = savePet(db, { name: 'Micia' }).id;
	const base = { kind: 'wet', grams: 85, moment: 'morning' } as const;
	wet = defaults.addMeal(db, petId, { ...base, food: 'Wet', startsOn: true }).id;
	dry = defaults.addMeal(db, petId, { ...base, food: 'Dry', startsOn: false }).id;
});
afterEach(() => {
	connection.client.close();
	rmSync(dir, { recursive: true, force: true });
});

const states = (date: string) =>
	Object.fromEntries(days.getDay(db, petId, date).meals.map((m) => [m.food, m.state]));

describe('default meals', () => {
	it('are only suggested, and nothing is recorded, until the day is confirmed', () => {
		expect(states(TODAY)).toEqual({ Wet: 'suggested', Dry: 'off' });
		expect(db.select().from(meal).all()).toHaveLength(0);

		days.confirmDay(db, petId, TODAY);
		expect(states(TODAY)).toEqual({ Wet: 'recorded', Dry: 'off' });
		expect(states(YESTERDAY)).toEqual({ Wet: 'suggested', Dry: 'off' });
	});

	it('that were switched off by hand stay off when the day is confirmed', () => {
		days.setDefaultMeal(db, petId, TODAY, wet, false);
		days.setDefaultMeal(db, petId, TODAY, dry, true);
		days.confirmDay(db, petId, TODAY);
		expect(states(TODAY)).toEqual({ Wet: 'off', Dry: 'recorded' });
	});

	it('added after a day was confirmed do not appear as given on it', () => {
		days.confirmDay(db, petId, TODAY);
		const extra = { food: 'New', kind: 'wet', grams: 10, moment: null } as const;
		defaults.addMeal(db, petId, { ...extra, startsOn: true });
		expect(states(TODAY)).toMatchObject({ New: 'off' });
	});

	it('leave past days unchanged when they are edited, and do not appear twice today', () => {
		days.confirmDay(db, petId, YESTERDAY);
		days.confirmDay(db, petId, TODAY);
		const change = { food: 'Other', kind: 'wet', grams: 50, moment: 'evening' } as const;
		defaults.editMeal(db, petId, wet, change, TODAY);

		expect(states(YESTERDAY)).toEqual({ Wet: 'recorded', Dry: 'off' });
		expect(states(TODAY)).toEqual({ Wet: 'recorded', Dry: 'off' });
		expect(states('2027-01-11')).toEqual({ Other: 'suggested', Dry: 'off' });
	});

	it('take a time in place of the old times of day, today and not before', () => {
		days.confirmDay(db, petId, YESTERDAY);
		days.confirmDay(db, petId, TODAY);
		const late = { food: 'Wet', kind: 'wet', grams: 85, moment: '19:30' } as const;
		defaults.editMeal(db, petId, wet, late, TODAY);
		const times = (date: string) =>
			days.getDay(db, petId, date).meals.map((m) => [m.food, m.moment]);
		expect(times(YESTERDAY)).toContainEqual(['Wet', 'morning']);
		// Dry is still in the morning, so it comes first.
		expect(times(TODAY)).toEqual([
			['Dry', 'morning'],
			['Wet', '19:30']
		]);
		const night = { ...late, food: 'Snack', moment: '06:15' };
		days.addExtraMeal(db, petId, TODAY, night);
		expect(times(TODAY)[0]).toEqual(['Snack', '06:15']);
	});

	it('stop being proposed when removed, and stay where they were recorded', () => {
		days.setDefaultMeal(db, petId, TODAY, wet, true);
		defaults.removeDefault(db, petId, 'meal', wet, TODAY);
		expect(states(TODAY)).toEqual({ Wet: 'recorded', Dry: 'off' });
		expect(states('2027-01-11')).toEqual({ Dry: 'off' });
	});

	it('keep the amounts that were changed for one day', () => {
		const target = { mealId: null, defaultMealId: wet };
		days.setMealAmounts(db, petId, TODAY, target, { gramsOffered: 80, gramsEaten: 0 });
		const [saved] = days.getDay(db, petId, TODAY).meals.filter((m) => m.food === 'Wet');
		expect(saved).toMatchObject({ offered: 80, eaten: 0, state: 'recorded' });
	});
});

describe('extra meals', () => {
	it('reuse a food with the same name and can be removed', () => {
		const extra = { food: 'WET', kind: 'dry', grams: 20, moment: null } as const;
		days.addExtraMeal(db, petId, TODAY, extra);
		expect(defaults.listFoods(db)).toHaveLength(2);
		const added = days.getDay(db, petId, TODAY).meals.find((m) => !m.defaultMealId);
		days.removeExtraMeal(db, petId, TODAY, added?.mealId ?? '');
		expect(days.getDay(db, petId, TODAY).meals).toHaveLength(2);
	});
});

describe('default notes', () => {
	it('keep their old text on past days', () => {
		const note = defaults.addNote(db, petId, 'Fresh water', true);
		days.confirmDay(db, petId, YESTERDAY);
		defaults.editNote(db, petId, note.id, { text: 'Clean water' }, TODAY);
		const text = (date: string) => days.getDay(db, petId, date).notes.map((n) => [n.text, n.state]);
		expect(text(YESTERDAY)).toEqual([['Fresh water', 'recorded']]);
		expect(text(TODAY)).toEqual([['Clean water', 'suggested']]);
	});

	it('can be edited to be ticked by hand, like the meals, and recorded days stay as they were', () => {
		const note = defaults.addNote(db, petId, 'Fresh water', true);
		const food = { food: 'Wet', kind: 'wet', grams: 85, moment: null } as const;
		days.confirmDay(db, petId, YESTERDAY);
		defaults.editNote(db, petId, note.id, { text: 'Fresh water', startsOn: false }, TODAY);
		defaults.editMeal(db, petId, wet, { ...food, startsOn: false }, TODAY);
		const noteState = (date: string) => days.getDay(db, petId, date).notes[0].state;
		expect([noteState(YESTERDAY), noteState(TODAY)]).toEqual(['recorded', 'off']);
		expect([states(YESTERDAY).Wet, states(TODAY).Wet]).toEqual(['recorded', 'off']);
	});
});

describe('counters', () => {
	const tap = (action: 'add' | 'remove' | 'none') => {
		days.count(db, petId, TODAY, 'pee', action);
		return days.getDay(db, petId, TODAY).pee;
	};

	it('go from not recorded to a number and back', () => {
		expect(tap('add')).toBe(1);
		expect(tap('remove')).toBe(0);
		expect(tap('remove')).toBeNull();
		expect(tap('none')).toBe(0);
		expect(days.getDay(db, petId, TODAY)).toMatchObject({ pee: 0, poop: null });
	});
});

it('remembers the latest weight before the day', () => {
	days.setWeight(db, petId, '2027-01-05', 4150);
	days.setWeight(db, petId, TODAY, 4200);
	expect(days.getDay(db, petId, TODAY)).toMatchObject({
		weight: 4200,
		lastWeight: { grams: 4150, date: '2027-01-05' }
	});
});

it('changes a default once when its form is sent twice', () => {
	const fields = { food: 'Twice', kind: 'wet' as const, grams: 80, moment: '08:00' };
	const meal = defaults.addMeal(db, petId, { ...fields, startsOn: true });
	const note = defaults.addNote(db, petId, 'Fountain', true);
	for (let i = 0; i < 2; i++) {
		defaults.editMeal(db, petId, meal.id, { ...fields, grams: 90 }, '2027-01-13');
		defaults.editNote(db, petId, note.id, { text: 'Clean fountain' }, '2027-01-13');
	}
	const today = days.getDay(db, petId, '2027-01-13');
	expect(today.meals.filter(({ food }) => food === 'Twice').map(({ offered }) => offered)).toEqual([
		90
	]);
	expect(today.notes.filter(({ text }) => /fountain/i.test(text))).toHaveLength(1);
});
