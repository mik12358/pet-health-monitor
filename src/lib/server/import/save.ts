import { and, eq, inArray, isNull, sql } from 'drizzle-orm';
import type { LocalDate } from '#lib/domain/dates.js';
import type { ImportedDay } from '#lib/domain/import.js';
import type { Db } from '../db/connect.js';
import {
	day,
	dayNote,
	defaultMeal,
	doseLog,
	episode,
	food,
	importBatch,
	meal,
	medication,
	treatment,
	treatmentSchedule
} from '../db/schema.js';
import { findOrAddFood, mealsOn } from '../services/defaults.js';
import { findOrAddMedication, listMedications, treatments } from '../services/treatments.js';
import { planTreatments, type NewDose } from './treatments.js';

// Ids are random and times can be equal, so the order is the one in which rows were added.
const latestFirst = sql`import_batch.rowid desc`;

/** What to do with days that already hold something. */
export const policies = ['skip', 'complete', 'replace'] as const;
export type Policy = (typeof policies)[number];

type Values = Pick<typeof day.$inferSelect, 'peeCount' | 'poopCount' | 'weightGrams' | 'notes'>;
type Change = {
	date: LocalDate;
	created: boolean;
	before: Partial<Values>;
	after: Partial<Values>;
	mealsAdded: string[];
	mealsRemoved: (typeof meal.$inferSelect)[];
	episodesAdded: string[];
	episodesRemoved: (typeof episode.$inferSelect)[];
};
type Changes = {
	days: Change[];
	foodsAdded: string[];
	// Missing in imports of the versions that could not read treatments.
	dosesAdded?: string[];
	treatmentsAdded?: string[];
	medicationsAdded?: string[];
};

/** The dates that already hold something. */
export function recordedDates(db: Db, petId: string): Set<LocalDate> {
	const dates = [
		...[day, meal, dayNote, episode].flatMap((table) =>
			db.selectDistinct({ date: table.date }).from(table).where(eq(table.petId, petId)).all()
		),
		...db
			.selectDistinct({ date: doseLog.date })
			.from(doseLog)
			.innerJoin(treatment, eq(treatment.id, doseLog.treatmentId))
			.where(eq(treatment.petId, petId))
			.all()
	];
	return new Set(dates.map(({ date }) => date));
}

/** Saves every day or, if anything fails, none. */
export function saveImport(
	db: Db,
	petId: string,
	source: { fileName: string; mapping: Record<string, string> },
	days: ImportedDay[],
	policy: Policy,
	today: LocalDate
) {
	return db.transaction((tx) => {
		const inside = tx as unknown as Db;
		const recorded = recordedDates(inside, petId);
		const todo = days.filter(({ date }) => policy !== 'skip' || !recorded.has(date));
		const knownFoods = new Set(
			tx
				.select({ id: food.id })
				.from(food)
				.all()
				.map(({ id }) => id)
		);
		const foods = new Map<string, string>();
		const foodId = (name: string) => {
			const key = name.toLowerCase();
			const id = foods.get(key) ?? findOrAddFood(inside, name, null).id;
			foods.set(key, id);
			return id;
		};
		const batch = tx
			.insert(importBatch)
			.values({ petId, ...source, rowCount: todo.length })
			.returning()
			.get();

		const changes = todo.map((item): Change => {
			const { date } = item;
			const thisDay = and(eq(day.petId, petId), eq(day.date, date));
			const row = tx.select().from(day).where(thisDay).get();
			const wanted: Values = {
				peeCount: item.pee,
				poopCount: item.poop,
				weightGrams: item.weight,
				notes: item.notes.join('\n') || null
			};
			const before: Partial<Values> = {};
			const after: Partial<Values> = {};
			// An empty cell never erases a value.
			for (const key of Object.keys(wanted) as (keyof Values)[]) {
				const old = row?.[key] ?? null;
				if (wanted[key] === null || (policy !== 'replace' && old !== null)) continue;
				Object.assign(before, { [key]: old });
				Object.assign(after, { [key]: wanted[key] });
			}
			const created = !recorded.has(date);
			// A day that comes only from the file is complete: today's defaults do not apply to it.
			const values = { ...after, ...(created && { confirmedAt: new Date() }) };
			if (Object.keys(values).length) {
				tx.insert(day)
					.values({ petId, date, importBatchId: batch.id, ...values })
					.onConflictDoUpdate({ target: [day.petId, day.date], set: values })
					.run();
			}

			const meals = tx
				.select()
				.from(meal)
				.where(and(eq(meal.petId, petId), eq(meal.date, date)))
				.all();
			const useMeals =
				item.meals.length > 0 && (policy === 'replace' || !meals.some((one) => one.given));
			const mealsRemoved = useMeals && policy === 'replace' ? meals : [];
			for (const { id } of mealsRemoved) tx.delete(meal).where(eq(meal.id, id)).run();
			// In a day that is not over the usual meals are still suggested. The file says what was
			// eaten, so they must not be added to it when the day ends.
			const kept = new Set(mealsRemoved.length ? [] : meals.map((one) => one.defaultMealId));
			const notGiven =
				useMeals && !created && !row?.confirmedAt
					? mealsOn(inside, petId, date).filter((one) => one.startsOn && !kept.has(one.id))
					: [];

			const episodes = tx
				.select()
				.from(episode)
				.where(and(eq(episode.petId, petId), eq(episode.date, date)))
				.all();
			const useEpisodes =
				item.episodes.length > 0 && (policy === 'replace' || episodes.length === 0);
			const episodesRemoved = useEpisodes ? episodes : [];
			for (const { id } of episodesRemoved) tx.delete(episode).where(eq(episode.id, id)).run();

			return {
				date,
				created,
				before,
				after,
				mealsRemoved,
				episodesRemoved,
				mealsAdded: [
					...(useMeals ? item.meals : []).map((one) => ({
						foodId: foodId(one.food),
						gramsOffered: one.grams
					})),
					...notGiven.map((one) => ({
						foodId: one.foodId,
						gramsOffered: one.grams,
						moment: one.moment,
						defaultMealId: one.id,
						given: false
					}))
				].map(
					(values) =>
						tx
							.insert(meal)
							.values({ petId, date, ...values })
							.returning()
							.get().id
				),
				episodesAdded: (useEpisodes ? item.episodes : []).map(
					(one) =>
						tx
							.insert(episode)
							.values({ petId, date, ...one })
							.returning()
							.get().id
				)
			};
		});
		const foodsAdded = [...foods.values()].filter((id) => !knownFoods.has(id));
		tx.update(importBatch)
			.set({
				changes: {
					days: changes,
					foodsAdded,
					...saveTreatments(inside, petId, todo, days, today)
				} satisfies Changes
			})
			.where(eq(importBatch.id, batch.id))
			.run();
		return { days: todo.length };
	});
}

function saveTreatments(
	db: Db,
	petId: string,
	todo: ImportedDay[],
	days: ImportedDay[],
	today: LocalDate
) {
	const plan = planTreatments(treatments(db, petId), todo, days, today);
	const medicationsBefore = new Set(listMedications(db).map(({ id }) => id));
	const medicationsAdded = new Set<string>();
	const addDose = (
		treatmentId: string,
		{ date, slot, amount, taken }: Pick<NewDose, 'date' | 'slot' | 'amount' | 'taken'>
	) =>
		db
			.insert(doseLog)
			.values({ treatmentId, date, slot, dose: amount, status: taken ? 'taken' : 'skipped' })
			.returning()
			.get().id;

	const dosesAdded = plan.doses.map((dose) => addDose(dose.treatmentId, dose));
	const treatmentsAdded = plan.treatments.map((one) => {
		// A medicine that the app knows brings its unit.
		const known = listMedications(db).find(
			({ name, unit }) =>
				name.toLowerCase() === one.name.toLowerCase() &&
				(!one.unit || unit.toLowerCase() === one.unit.toLowerCase())
		);
		const { id: medicationId } =
			known ?? findOrAddMedication(db, { name: one.name, kind: 'medicine', unit: one.unit ?? '' });
		if (!medicationsBefore.has(medicationId)) medicationsAdded.add(medicationId);
		const { startDate, endDate, dose, times } = one;
		const { id } = db
			.insert(treatment)
			.values({ petId, medicationId, startDate, endDate })
			.returning()
			.get();
		db.insert(treatmentSchedule)
			.values({ treatmentId: id, validFrom: startDate, dose, times })
			.run();
		for (const dose of one.doses) dosesAdded.push(addDose(id, dose));
		return id;
	});
	return { dosesAdded, treatmentsAdded, medicationsAdded: [...medicationsAdded] };
}

export function listImports(db: Db, petId: string) {
	return db
		.select({
			id: importBatch.id,
			fileName: importBatch.fileName,
			days: importBatch.rowCount,
			createdAt: importBatch.createdAt,
			revertedAt: importBatch.revertedAt
		})
		.from(importBatch)
		.where(eq(importBatch.petId, petId))
		.orderBy(latestFirst)
		.all();
}

/** The fields chosen in past imports, by column title. The latest choice wins. */
export function knownMapping(db: Db, petId: string): Record<string, string> {
	const past = db
		.select({ mapping: importBatch.mapping })
		.from(importBatch)
		.where(eq(importBatch.petId, petId))
		.orderBy(sql`rowid`)
		.all();
	return Object.assign({}, ...past.map(({ mapping }) => mapping ?? {})) as Record<string, string>;
}

/** The import that can be undone: only the latest, so that undoing never crosses another one. */
export function lastImport(db: Db, petId: string) {
	return db
		.select()
		.from(importBatch)
		.where(and(eq(importBatch.petId, petId), isNull(importBatch.revertedAt)))
		.orderBy(latestFirst)
		.limit(1)
		.get();
}

/** Whether a day has a meal, a note, an episode or a dose of its own. */
function holdsItems(db: Db, petId: string, date: LocalDate) {
	const found = [meal, dayNote, episode].some((table) =>
		db
			.select({ date: table.date })
			.from(table)
			.where(and(eq(table.petId, petId), eq(table.date, date)))
			.limit(1)
			.get()
	);
	if (found) return true;
	const dose = db
		.select({ id: doseLog.id })
		.from(doseLog)
		.innerJoin(treatment, eq(treatment.id, doseLog.treatmentId))
		.where(and(eq(treatment.petId, petId), eq(doseLog.date, date)));
	return !!dose.limit(1).get();
}

/** Puts days back as they were. A value changed by hand after the import stays. */
export function undoImport(db: Db, petId: string, id: string) {
	return db.transaction((tx) => {
		const inside = tx as unknown as Db;
		const batch = lastImport(inside, petId);
		if (batch?.id !== id) return false;
		const {
			days,
			foodsAdded,
			dosesAdded = [],
			treatmentsAdded = [],
			medicationsAdded = []
		} = batch.changes as Changes;
		// One by one, because a query can hold only so many values.
		for (const doseId of dosesAdded) tx.delete(doseLog).where(eq(doseLog.id, doseId)).run();
		for (const treatmentId of treatmentsAdded) {
			// Doses recorded by hand since then keep their treatment.
			const mine = eq(doseLog.treatmentId, treatmentId);
			if (tx.select().from(doseLog).where(mine).limit(1).get()) continue;
			tx.delete(treatment).where(eq(treatment.id, treatmentId)).run();
		}
		for (const medicationId of medicationsAdded) {
			const mine = eq(treatment.medicationId, medicationId);
			if (tx.select().from(treatment).where(mine).limit(1).get()) continue;
			tx.delete(medication).where(eq(medication.id, medicationId)).run();
		}
		for (const change of days) {
			const { date } = change;
			if (change.mealsAdded.length)
				tx.delete(meal).where(inArray(meal.id, change.mealsAdded)).run();
			if (change.episodesAdded.length) {
				tx.delete(episode).where(inArray(episode.id, change.episodesAdded)).run();
			}
			for (const row of change.mealsRemoved)
				tx.insert(meal).values(row).onConflictDoNothing().run();
			for (const row of change.episodesRemoved) {
				tx.insert(episode).values(row).onConflictDoNothing().run();
			}

			const thisDay = and(eq(day.petId, petId), eq(day.date, date));
			const row = tx.select().from(day).where(thisDay).get();
			if (!row) continue;
			const restored = { ...row };
			for (const key of Object.keys(change.after) as (keyof Values)[]) {
				if (row[key] === change.after[key]) Object.assign(restored, { [key]: change.before[key] });
			}
			const isEmpty =
				restored.peeCount === null &&
				restored.poopCount === null &&
				restored.weightGrams === null &&
				restored.notes === null;
			// What was added by hand since then keeps its day.
			if (change.created && isEmpty && !holdsItems(inside, petId, date))
				tx.delete(day).where(thisDay).run();
			else
				tx.update(day)
					.set({ ...restored, importBatchId: null })
					.where(thisDay)
					.run();
		}
		for (const foodId of foodsAdded) {
			const used =
				tx.select().from(meal).where(eq(meal.foodId, foodId)).limit(1).get() ??
				tx.select().from(defaultMeal).where(eq(defaultMeal.foodId, foodId)).limit(1).get();
			if (!used) tx.delete(food).where(eq(food.id, foodId)).run();
		}
		tx.update(importBatch).set({ revertedAt: new Date() }).where(eq(importBatch.id, id)).run();
		return true;
	});
}
