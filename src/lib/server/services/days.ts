import { and, asc, desc, eq, isNotNull, isNull, lt } from 'drizzle-orm';
import type { LocalDate } from '#lib/domain/dates.js';
import { applyCount, byTime, type Counter, type CounterAction } from '#lib/domain/options.js';
import type { Db } from '../db/connect.js';
import { day, dayNote, episode, food, meal } from '../db/schema.js';
import { dosesOn, setDose } from './treatments.js';
import { findOrAddFood, listEpisodes, mealsOn, notesOn, type MealFields } from './defaults.js';

/**
 * recorded: saved as given. suggested: a default that starts on, not saved yet. off: everything else.
 * Only recorded items count in charts and exports.
 */
export type ItemState = 'recorded' | 'suggested' | 'off';

const oneDay = (petId: string, date: LocalDate) => and(eq(day.petId, petId), eq(day.date, date));

export function getDay(db: Db, petId: string, date: LocalDate) {
	const row = db.select().from(day).where(oneDay(petId, date)).get();
	const confirmed = !!row?.confirmedAt;
	const unsaved = (startsOn: boolean): ItemState => (startsOn && !confirmed ? 'suggested' : 'off');

	const savedMeals = db
		.select({
			id: meal.id,
			defaultMealId: meal.defaultMealId,
			food: food.name,
			offered: meal.gramsOffered,
			eaten: meal.gramsEaten,
			moment: meal.moment,
			given: meal.given
		})
		.from(meal)
		.innerJoin(food, eq(food.id, meal.foodId))
		.where(and(eq(meal.petId, petId), eq(meal.date, date)))
		.orderBy(asc(meal.id))
		.all();
	const defaults = mealsOn(db, petId, date);
	const shown = new Set(defaults.map((d) => d.id));
	const meals = byTime([
		...defaults.map((d) => {
			const saved = savedMeals.find((s) => s.defaultMealId === d.id);
			return {
				key: d.id,
				defaultMealId: d.id,
				mealId: saved?.id ?? null,
				food: saved?.food ?? d.food,
				offered: saved?.offered ?? d.grams,
				eaten: saved?.eaten ?? null,
				moment: saved ? saved.moment : d.moment,
				state: saved ? ((saved.given ? 'recorded' : 'off') as ItemState) : unsaved(d.startsOn)
			};
		}),
		...savedMeals
			.filter((s) => s.given && !(s.defaultMealId && shown.has(s.defaultMealId)))
			.map((s) => ({
				key: s.id,
				defaultMealId: null,
				mealId: s.id,
				food: s.food,
				offered: s.offered,
				eaten: s.eaten,
				moment: s.moment,
				state: 'recorded'
			}))
	]);

	const savedNotes = db
		.select()
		.from(dayNote)
		.where(and(eq(dayNote.petId, petId), eq(dayNote.date, date)))
		.all();
	const noteDefaults = notesOn(db, petId, date);
	const notes = [
		...noteDefaults.map((d) => {
			const saved = savedNotes.find((s) => s.defaultNoteId === d.id);
			return {
				id: d.id,
				text: saved?.text ?? d.text,
				state: saved ? ((saved.present ? 'recorded' : 'off') as ItemState) : unsaved(d.startsOn)
			};
		}),
		...savedNotes
			.filter((s) => s.present && !noteDefaults.some((d) => d.id === s.defaultNoteId))
			.map((s) => ({ id: s.defaultNoteId, text: s.text, state: 'recorded' }))
	];

	return {
		date,
		confirmed,
		pee: row?.peeCount ?? null,
		poop: row?.poopCount ?? null,
		weight: row?.weightGrams ?? null,
		freeNote: row?.notes ?? '',
		lastWeight:
			db
				.select({ grams: day.weightGrams, date: day.date })
				.from(day)
				.where(and(eq(day.petId, petId), lt(day.date, date), isNotNull(day.weightGrams)))
				.orderBy(desc(day.date))
				.limit(1)
				.get() ?? null,
		meals,
		doses: dosesOn(db, petId, date, confirmed),
		notes,
		quickEpisodes: listEpisodes(db, petId),
		episodes: db
			.select({
				id: episode.id,
				time: episode.time,
				type: episode.type,
				severity: episode.severity,
				notes: episode.notes
			})
			.from(episode)
			.where(and(eq(episode.petId, petId), eq(episode.date, date)))
			.orderBy(asc(episode.time), asc(episode.id))
			.all()
	};
}

export type Day = ReturnType<typeof getDay>;

function setDay(
	db: Db,
	petId: string,
	date: LocalDate,
	values: Partial<Omit<typeof day.$inferInsert, 'petId' | 'date'>>
) {
	db.insert(day)
		.values({ petId, date, ...values })
		.onConflictDoUpdate({ target: [day.petId, day.date], set: values })
		.run();
}

export const setWeight = (db: Db, petId: string, date: LocalDate, weightGrams: number | null) =>
	setDay(db, petId, date, { weightGrams });

export const setFreeNote = (db: Db, petId: string, date: LocalDate, notes: string | null) =>
	setDay(db, petId, date, { notes });

/** Applies one tap on a counter. */
export function count(
	db: Db,
	petId: string,
	date: LocalDate,
	counter: Counter,
	action: CounterAction
) {
	const column = counter === 'pee' ? 'peeCount' : 'poopCount';
	const current = db.select().from(day).where(oneDay(petId, date)).get()?.[column] ?? null;
	setDay(db, petId, date, { [column]: applyCount(current, action) });
}

/** Records whether a default meal was given. False when that day has no such default. */
export function setDefaultMeal(
	db: Db,
	petId: string,
	date: LocalDate,
	defaultMealId: string,
	given: boolean
) {
	const source = mealsOn(db, petId, date).find((d) => d.id === defaultMealId);
	if (!source) return false;
	db.insert(meal)
		.values({
			petId,
			date,
			defaultMealId,
			foodId: source.foodId,
			gramsOffered: source.grams,
			moment: source.moment,
			given
		})
		.onConflictDoUpdate({ target: [meal.petId, meal.date, meal.defaultMealId], set: { given } })
		.run();
	return true;
}

export function setMealAmounts(
	db: Db,
	petId: string,
	date: LocalDate,
	target: { mealId: string | null; defaultMealId: string | null },
	amounts: { gramsOffered: number; gramsEaten: number | null }
) {
	// An amount for a default that is not saved yet also records that it was given.
	if (target.defaultMealId && !setDefaultMeal(db, petId, date, target.defaultMealId, true)) {
		return false;
	}
	const which = target.defaultMealId
		? eq(meal.defaultMealId, target.defaultMealId)
		: eq(meal.id, target.mealId ?? '');
	return (
		db
			.update(meal)
			.set(amounts)
			.where(and(eq(meal.petId, petId), eq(meal.date, date), which))
			.run().changes > 0
	);
}

export function addExtraMeal(
	db: Db,
	petId: string,
	date: LocalDate,
	fields: MealFields,
	id?: string
) {
	const { id: foodId } = findOrAddFood(db, fields.food, fields.kind);
	db.insert(meal)
		.values({ id, petId, date, foodId, gramsOffered: fields.grams, moment: fields.moment })
		.run();
}

export function removeExtraMeal(db: Db, petId: string, date: LocalDate, mealId: string) {
	db.delete(meal)
		.where(and(eq(meal.id, mealId), eq(meal.petId, petId), eq(meal.date, date)))
		.run();
}

export function setDefaultNote(
	db: Db,
	petId: string,
	date: LocalDate,
	defaultNoteId: string,
	present: boolean
) {
	const mine = and(
		eq(dayNote.petId, petId),
		eq(dayNote.date, date),
		eq(dayNote.defaultNoteId, defaultNoteId)
	);
	if (db.update(dayNote).set({ present }).where(mine).run().changes) return true;
	const source = notesOn(db, petId, date).find((d) => d.id === defaultNoteId);
	if (!source) return false;
	db.insert(dayNote).values({ petId, date, defaultNoteId, text: source.text, present }).run();
	return true;
}

export function addEpisode(
	db: Db,
	petId: string,
	date: LocalDate,
	fields: Pick<typeof episode.$inferInsert, 'time' | 'type' | 'severity' | 'notes'>,
	id?: string
) {
	db.insert(episode)
		.values({ id, petId, date, ...fields })
		.run();
}

export function editEpisode(
	db: Db,
	petId: string,
	{
		id,
		...fields
	}: { id: string } & Pick<typeof episode.$inferInsert, 'time' | 'type' | 'severity' | 'notes'>
) {
	const mine = and(eq(episode.id, id), eq(episode.petId, petId));
	return db.update(episode).set(fields).where(mine).run().changes > 0;
}

export function removeEpisode(db: Db, petId: string, id: string) {
	db.delete(episode)
		.where(and(eq(episode.id, id), eq(episode.petId, petId)))
		.run();
}

/**
 * Notes that someone has recorded something in a day. The defaults that start on then count too:
 * when the day ends, or at once if it is over. A day that nobody touches stays "not recorded".
 */
export function touch(db: Db, petId: string, date: LocalDate, today: LocalDate) {
	const row = db.select().from(day).where(oneDay(petId, date)).get();
	if (row?.confirmedAt) return;
	if (date < today) confirmDay(db, petId, date);
	else if (!row?.touchedAt) setDay(db, petId, date, { touchedAt: new Date() });
}

/** Completes the days that are over. */
export function closeDays(db: Db, today: LocalDate) {
	const open = db
		.select({ petId: day.petId, date: day.date })
		.from(day)
		.where(and(isNotNull(day.touchedAt), isNull(day.confirmedAt), lt(day.date, today)))
		.all();
	for (const { petId, date } of open) confirmDay(db, petId, date);
}

/** Saves every suggestion as it is shown. Later changes to the defaults no longer affect this day. */
export function confirmDay(db: Db, petId: string, date: LocalDate) {
	db.transaction((tx) => {
		const inside = tx as unknown as Db;
		const { meals, doses, notes } = getDay(inside, petId, date);
		for (const item of meals) {
			if (item.state === 'suggested') setDefaultMeal(inside, petId, date, item.key, true);
		}
		for (const item of doses) {
			if (item.state === 'suggested') {
				setDose(inside, petId, date, item.treatmentId, item.slot, true);
			}
		}
		for (const item of notes) {
			if (item.state === 'suggested') setDefaultNote(inside, petId, date, item.id, true);
		}
		setDay(inside, petId, date, { confirmedAt: new Date() });
	});
}
