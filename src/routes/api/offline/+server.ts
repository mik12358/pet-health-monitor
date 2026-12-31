import { json } from '@sveltejs/kit';
import { APP_TIMEZONE } from '$app/env/private';
import { daysOf } from '#lib/domain/charts.js';
import { addDays } from '#lib/domain/dates.js';
import { getDay } from '#lib/server/services/days.js';
import { listFoods } from '#lib/server/services/defaults.js';
import { requirePet } from '#lib/server/services/pets.js';
import { today } from '#lib/server/today.js';
import type { RequestHandler } from './$types';

const DAYS_BEFORE = 6;
const DAYS_AFTER = 14;

function snapshot() {
	const { db, pet } = requirePet();
	const now = today();
	return {
		timeZone: APP_TIMEZONE,
		pet: { name: pet.name, photo: pet.photo, birthDate: pet.birthDate },
		foods: listFoods(db),
		days: Object.fromEntries(
			daysOf(addDays(now, -DAYS_BEFORE), addDays(now, DAYS_AFTER)).map((date) => [
				date,
				getDay(db, pet.id, date)
			])
		)
	};
}
export type Snapshot = ReturnType<typeof snapshot>;

/** What a phone keeps to work without a connection: the last week, and the plan of the next two. */
export const GET: RequestHandler = () =>
	json(snapshot(), { headers: { 'cache-control': 'no-store' } });
