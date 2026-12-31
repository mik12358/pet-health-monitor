import { z } from 'zod';
import {
	checkbox,
	grams,
	mealFields,
	optionalGrams,
	optionalText,
	optionalWeight
} from '../fields.js';
import type { Day } from '../server/services/days.js';
import { applyCount, byTime, episodeTypes, severities } from './options.js';

const id = z.string().min(1).max(64);

/** Everything that can be recorded in a day, with the fields it needs. */
export const recordFields = {
	count: z.object({ counter: z.enum(['pee', 'poop']), tap: z.enum(['add', 'remove', 'none']) }),
	meal: z.object({ id, on: checkbox }),
	dose: z.object({ id, slot: id, on: checkbox }),
	amounts: z.object({
		mealId: optionalText(64),
		defaultMealId: optionalText(64),
		offered: grams,
		eaten: optionalGrams
	}),
	extraMeal: z.object(mealFields),
	removeMeal: z.object({ mealId: id }),
	weight: z.object({ weight: optionalWeight }),
	note: z.object({ id, on: checkbox }),
	freeNote: z.object({ text: optionalText(5000) }),
	episode: z.object({
		type: z.enum(episodeTypes),
		time: z
			.string()
			.regex(/^([01]\d|2[0-3]):[0-5]\d$|^$/)
			.transform((value) => value || null),
		severity: z.enum(['', ...severities]).transform((value) => value || null),
		notes: optionalText(1000)
	}),
	removeEpisode: z.object({ id }),
	confirm: z.object({})
};
export type RecordAction = keyof typeof recordFields;

/** One change to a day, as it was typed. Its id makes sending it again harmless. */
export type DayRecord = {
	id: string;
	date: string;
	action: RecordAction;
	fields: Record<string, string>;
};

type Fields<A extends RecordAction> = z.output<(typeof recordFields)[A]>;
/** One function for each action, with its fields already checked. */
export type Handlers<T> = { [A in RecordAction]: (fields: Fields<A>) => T };

export const isAction = (name: string): name is RecordAction => Object.hasOwn(recordFields, name);

type Change = Pick<DayRecord, 'action' | 'fields'>;

/** What is wrong with the fields, or nothing. */
export const errorOf = ({ action, fields }: Change) => recordFields[action].safeParse(fields).error;

/** Runs the function for the action. The fields must be right already. */
export function handle<T>({ action, fields }: Change, handlers: Handlers<T>): T {
	const run = handlers[action] as (fields: unknown) => T;
	return run(recordFields[action].parse(fields));
}

/** The day as it will be once the server has saved the record. */
export function applyRecord(day: Day, record: DayRecord): Day {
	const toggled = (on: boolean) => (on ? 'recorded' : 'off');
	const saved = <T extends { state: string }>(item: T): T =>
		item.state === 'suggested' ? { ...item, state: 'recorded' } : item;

	const changed = handle<Partial<Day>>(record, {
		count: ({ counter, tap }) => ({ [counter]: applyCount(day[counter], tap) }),
		meal: (f) => ({
			meals: day.meals.map((one) =>
				one.defaultMealId === f.id ? { ...one, state: toggled(f.on) } : one
			)
		}),
		dose: (f) => ({
			doses: day.doses.map((one) =>
				one.treatmentId === f.id && one.slot === f.slot
					? { ...one, state: f.on || one.whenNeeded ? toggled(f.on) : 'skipped' }
					: one
			)
		}),
		amounts: ({ offered, eaten, ...target }) => ({
			meals: day.meals.map((one) =>
				one.key === (target.defaultMealId ?? target.mealId)
					? { ...one, offered, eaten, state: 'recorded' }
					: one
			)
		}),
		extraMeal: ({ food, grams, moment }) => ({
			meals: byTime([
				...day.meals,
				{
					key: record.id,
					mealId: record.id,
					defaultMealId: null,
					food,
					offered: grams,
					eaten: null,
					moment,
					state: 'recorded'
				}
			])
		}),
		removeMeal: ({ mealId }) => ({ meals: day.meals.filter(({ key }) => key !== mealId) }),
		weight: ({ weight }) => ({ weight }),
		note: (f) => ({
			notes: day.notes.map((one) => (one.id === f.id ? { ...one, state: toggled(f.on) } : one))
		}),
		freeNote: ({ text }) => ({ freeNote: text ?? '' }),
		episode: (f) => ({ episodes: [...day.episodes, { id: record.id, ...f }] }),
		removeEpisode: (f) => ({ episodes: day.episodes.filter(({ id }) => id !== f.id) }),
		confirm: () => ({
			confirmed: true,
			meals: day.meals.map(saved),
			doses: day.doses.map(saved),
			notes: day.notes.map(saved)
		})
	});
	return { ...day, ...changed };
}
