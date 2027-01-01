import { and, asc, eq, gte, isNull, lte, or, sql } from 'drizzle-orm';
import { addDays, type LocalDate } from '#lib/domain/dates.js';
import { byTime } from '#lib/domain/options.js';
import type { Db } from '../db/connect.js';
import { dayNote, defaultEpisode, defaultMeal, defaultNote, food, meal } from '../db/schema.js';

// A new default applies to past days too, so that they can be filled in with it.
// An edited one starts today, and the old version keeps the days before.
const ALWAYS = '2000-01-01';

type FoodKind = typeof food.$inferSelect.kind;
export type MealFields = {
	food: string;
	kind: FoodKind;
	grams: number;
	moment: string | null;
};
/** Left out, an edited default keeps what it has. */
type StartsOn = { startsOn?: boolean };

/**
 * Finds a food by name, whatever its capitals, or adds it. The kind belongs to the food, so
 * choosing another one corrects it everywhere. Null leaves it alone, for a file that has none.
 */
export function findOrAddFood(db: Db, name: string, kind: FoodKind | null) {
	const known = db
		.select()
		.from(food)
		.all()
		.find((f) => f.name.toLowerCase() === name.toLowerCase());
	if (!known) {
		return db
			.insert(food)
			.values({ name, kind: kind ?? 'other' })
			.returning()
			.get();
	}
	if (kind && kind !== known.kind) {
		db.update(food).set({ kind }).where(eq(food.id, known.id)).run();
	}
	return known;
}

export function listFoods(db: Db) {
	return db.select().from(food).where(eq(food.archived, false)).orderBy(asc(food.name)).all();
}

export function mealsOn(db: Db, petId: string, date: LocalDate) {
	const meals = db
		.select({
			id: defaultMeal.id,
			foodId: food.id,
			food: food.name,
			kind: food.kind,
			grams: defaultMeal.grams,
			moment: defaultMeal.moment,
			startsOn: defaultMeal.startsOn
		})
		.from(defaultMeal)
		.innerJoin(food, eq(food.id, defaultMeal.foodId))
		.where(
			and(
				eq(defaultMeal.petId, petId),
				lte(defaultMeal.validFrom, date),
				or(isNull(defaultMeal.validTo), gte(defaultMeal.validTo, date))
			)
		)
		.orderBy(asc(food.name), asc(defaultMeal.id))
		.all();
	return byTime(meals);
}

export function notesOn(db: Db, petId: string, date: LocalDate) {
	return db
		.select({ id: defaultNote.id, text: defaultNote.text, startsOn: defaultNote.startsOn })
		.from(defaultNote)
		.where(
			and(
				eq(defaultNote.petId, petId),
				lte(defaultNote.validFrom, date),
				or(isNull(defaultNote.validTo), gte(defaultNote.validTo, date))
			)
		)
		.orderBy(asc(defaultNote.text), asc(defaultNote.id))
		.all();
}

export function addMeal(db: Db, petId: string, fields: MealFields & { startsOn: boolean }) {
	const { id: foodId } = findOrAddFood(db, fields.food, fields.kind);
	const { grams, moment, startsOn } = fields;
	return db
		.insert(defaultMeal)
		.values({ petId, foodId, grams, moment, startsOn, validFrom: ALWAYS })
		.returning()
		.get();
}

export function addNote(db: Db, petId: string, text: string, startsOn: boolean) {
	return db
		.insert(defaultNote)
		.values({ petId, text, startsOn, validFrom: ALWAYS })
		.returning()
		.get();
}

/** A form sent twice, or from an old page. Editing that version again would add a second default. */
const isReplaced = ({ validTo }: { validTo: LocalDate | null }, today: LocalDate) =>
	validTo !== null && validTo < today;

export function editMeal(
	db: Db,
	petId: string,
	id: string,
	fields: MealFields & StartsOn,
	today: LocalDate
) {
	db.transaction((tx) => {
		const mine = and(eq(defaultMeal.id, id), eq(defaultMeal.petId, petId));
		const old = tx.select().from(defaultMeal).where(mine).get();
		if (!old || isReplaced(old, today)) return;
		const { id: foodId } = findOrAddFood(tx as unknown as Db, fields.food, fields.kind);
		const values = {
			foodId,
			grams: fields.grams,
			moment: fields.moment,
			startsOn: fields.startsOn ?? old.startsOn
		};
		// Today follows a new time also where the meal is recorded already.
		if (fields.moment !== old.moment) {
			tx.update(meal)
				.set({ moment: fields.moment })
				.where(and(eq(meal.defaultMealId, id), gte(meal.date, today)))
				.run();
		}
		if (old.validFrom === today) {
			tx.update(defaultMeal).set(values).where(mine).run();
			return;
		}
		tx.update(defaultMeal)
			.set({ validTo: addDays(today, -1) })
			.where(mine)
			.run();
		const next = tx
			.insert(defaultMeal)
			.values({ petId, ...values, validFrom: today })
			.returning()
			.get();
		// What is already recorded today now belongs to the new version.
		tx.update(meal)
			.set({ defaultMealId: next.id })
			.where(and(eq(meal.defaultMealId, id), gte(meal.date, today)))
			.run();
	});
}

export function editNote(
	db: Db,
	petId: string,
	id: string,
	fields: { text: string } & StartsOn,
	today: LocalDate
) {
	db.transaction((tx) => {
		const mine = and(eq(defaultNote.id, id), eq(defaultNote.petId, petId));
		const old = tx.select().from(defaultNote).where(mine).get();
		if (!old || isReplaced(old, today)) return;
		const values = { text: fields.text, startsOn: fields.startsOn ?? old.startsOn };
		if (old.validFrom === today) {
			tx.update(defaultNote).set(values).where(mine).run();
			return;
		}
		tx.update(defaultNote)
			.set({ validTo: addDays(today, -1) })
			.where(mine)
			.run();
		const next = tx
			.insert(defaultNote)
			.values({ petId, ...values, validFrom: today })
			.returning()
			.get();
		tx.update(dayNote)
			.set({ defaultNoteId: next.id })
			.where(and(eq(dayNote.defaultNoteId, id), gte(dayNote.date, today)))
			.run();
	});
}

const tables = { meal: defaultMeal, note: defaultNote };
export type DefaultKind = keyof typeof tables;

export function setStartsOn(
	db: Db,
	petId: string,
	kind: DefaultKind,
	id: string,
	startsOn: boolean
) {
	const table = tables[kind];
	db.update(table)
		.set({ startsOn })
		.where(and(eq(table.id, id), eq(table.petId, petId)))
		.run();
}

/** Stops proposing a default from today on. Days already recorded keep it. */
export function removeDefault(
	db: Db,
	petId: string,
	kind: DefaultKind,
	id: string,
	today: LocalDate
) {
	const table = tables[kind];
	db.update(table)
		.set({ validTo: addDays(today, -1) })
		.where(and(eq(table.id, id), eq(table.petId, petId)))
		.run();
}

export function listEpisodes(db: Db, petId: string) {
	return db
		.select({ id: defaultEpisode.id, type: defaultEpisode.type })
		.from(defaultEpisode)
		.where(eq(defaultEpisode.petId, petId))
		.orderBy(sql`rowid`)
		.all();
}

export function addEpisodeType(db: Db, petId: string, type: string) {
	const isKnown = listEpisodes(db, petId).some(
		(one) => one.type.toLowerCase() === type.toLowerCase()
	);
	if (!isKnown) db.insert(defaultEpisode).values({ petId, type }).run();
}

export function removeEpisodeType(db: Db, petId: string, id: string) {
	db.delete(defaultEpisode)
		.where(and(eq(defaultEpisode.id, id), eq(defaultEpisode.petId, petId)))
		.run();
}
