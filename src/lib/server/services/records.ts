import { lt } from 'drizzle-orm';
import type { LocalDate } from '#lib/domain/dates.js';
import { errorOf, handle, type DayRecord } from '#lib/domain/records.js';
import { problemOf } from '#lib/fields.js';
import { m } from '#lib/paraglide/messages.js';
import type { Db } from '../db/connect.js';
import { counterOperation } from '../db/schema.js';
import * as days from './days.js';
import { setDose } from './treatments.js';

const OPERATIONS_KEPT_MS = 90 * 24 * 60 * 60 * 1000;

/**
 * Saves a change to a day, or says what is wrong with it: a value that makes no sense, or an item
 * that someone has changed or removed since the page was loaded. One that comes twice is saved once.
 */
export function save(db: Db, petId: string, record: DayRecord, today: LocalDate) {
	const error = errorOf(record);
	if (error) return problemOf(error);
	const { id, date } = record;

	const found = db.transaction((tx) => {
		const inserted = tx.insert(counterOperation).values({ id }).onConflictDoNothing().run();
		if (!inserted.changes) return true;
		const inside = tx as unknown as Db;
		const at = [inside, petId, date] as const;
		const result = handle<boolean | void>(record, {
			count: (f) => days.count(...at, f.counter, f.tap),
			meal: (f) => days.setDefaultMeal(...at, f.id, f.on),
			dose: (f) => setDose(...at, f.id, f.slot, f.on),
			amounts: ({ offered, eaten, ...target }) =>
				days.setMealAmounts(...at, target, { gramsOffered: offered, gramsEaten: eaten }),
			// The id of the record becomes the id of the row, so that it can be removed while offline.
			extraMeal: (f) => days.addExtraMeal(...at, f, id),
			removeMeal: (f) => days.removeExtraMeal(...at, f.mealId),
			weight: (f) => days.setWeight(...at, f.weight),
			note: (f) => days.setDefaultNote(...at, f.id, f.on),
			freeNote: (f) => days.setFreeNote(...at, f.text),
			episode: (f) => days.addEpisode(...at, f, id),
			editEpisode: (f) => days.editEpisode(inside, petId, f),
			removeEpisode: (f) => days.removeEpisode(inside, petId, f.id),
			confirm: () => days.confirmDay(...at)
		});
		if (result !== false) days.touch(...at, today);
		tx.delete(counterOperation)
			.where(lt(counterOperation.createdAt, new Date(Date.now() - OPERATIONS_KEPT_MS)))
			.run();
		return result;
	});
	return found === false ? { field: '', message: m.error_gone() } : null;
}
