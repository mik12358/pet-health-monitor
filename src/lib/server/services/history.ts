import { and, asc, between, eq, gte, lte } from 'drizzle-orm';
import type { LocalDate } from '#lib/domain/dates.js';
import { byTime } from '#lib/domain/options.js';
import type { Db } from '../db/connect.js';
import { day, dayNote, doseLog, episode, food, meal, medication, treatment } from '../db/schema.js';

export type RecordedDay = ReturnType<typeof emptyDay>;

const emptyDay = (date: LocalDate) => ({
	date,
	confirmed: false,
	pee: null as number | null,
	poop: null as number | null,
	weight: null as number | null,
	/** The chosen default notes. */
	notes: [] as string[],
	freeNote: null as string | null,
	meals: [] as {
		food: string;
		kind: string;
		offered: number | null;
		eaten: number | null;
		moment: string | null;
	}[],
	doses: [] as { name: string; unit: string; dose: number | null; slot: string; taken: boolean }[],
	episodes: [] as {
		type: string;
		time: string | null;
		severity: 'mild' | 'moderate' | 'severe' | null;
		notes: string | null;
	}[]
});

/** The days from `start` to `end` that hold something, in order. Suggestions are not included. */
export function recordedDays(db: Db, petId: string, start: LocalDate, end: LocalDate) {
	const days = new Map<LocalDate, RecordedDay>();
	const at = (date: LocalDate) => {
		if (!days.has(date)) days.set(date, emptyDay(date));
		return days.get(date)!;
	};
	const within = (table: typeof day | typeof dayNote | typeof meal | typeof episode) =>
		and(eq(table.petId, petId), between(table.date, start, end));

	for (const { text, date } of db
		.select()
		.from(dayNote)
		.where(and(within(dayNote), eq(dayNote.present, true)))
		.orderBy(asc(dayNote.text))
		.all()) {
		at(date).notes.push(text);
	}
	for (const row of db.select().from(day).where(within(day)).all()) {
		const target = at(row.date);
		target.confirmed = !!row.confirmedAt;
		target.pee = row.peeCount;
		target.poop = row.poopCount;
		target.weight = row.weightGrams;
		target.freeNote = row.notes;
	}
	for (const { date, ...row } of db
		.select({
			date: meal.date,
			food: food.name,
			kind: food.kind,
			offered: meal.gramsOffered,
			eaten: meal.gramsEaten,
			moment: meal.moment
		})
		.from(meal)
		.innerJoin(food, eq(food.id, meal.foodId))
		.where(and(within(meal), eq(meal.given, true)))
		.orderBy(asc(food.name))
		.all()) {
		at(date).meals.push(row);
	}
	for (const { date, status, ...row } of db
		.select({
			date: doseLog.date,
			name: medication.name,
			unit: medication.unit,
			dose: doseLog.dose,
			slot: doseLog.slot,
			status: doseLog.status
		})
		.from(doseLog)
		.innerJoin(treatment, eq(treatment.id, doseLog.treatmentId))
		.innerJoin(medication, eq(medication.id, treatment.medicationId))
		.where(and(eq(treatment.petId, petId), gte(doseLog.date, start), lte(doseLog.date, end)))
		.orderBy(asc(doseLog.slot), asc(medication.name))
		.all()) {
		at(date).doses.push({ ...row, taken: status === 'taken' });
	}
	for (const { date, type, time, severity, notes } of db
		.select()
		.from(episode)
		.where(within(episode))
		.orderBy(asc(episode.time))
		.all()) {
		at(date).episodes.push({ type, time, severity, notes });
	}
	for (const target of days.values()) target.meals = byTime(target.meals);
	return [...days.values()].sort((a, b) => a.date.localeCompare(b.date));
}

export const notesOf = ({ notes, freeNote }: RecordedDay) =>
	freeNote ? [...notes, freeNote] : notes;
