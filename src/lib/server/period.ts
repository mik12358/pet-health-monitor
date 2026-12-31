import { addDays } from '#lib/domain/dates.js';
import type { Db } from './db/connect.js';
import { recordedDates } from './import/save.js';
import { pastOrToday, today } from './today.js';

const EARLIEST = '1990-01-01';

/** The period in an address, never in the future. Anything missing or wrong gets a default. */
export function readPeriod(db: Db, petId: string, params: URLSearchParams, defaultDays: number) {
	const now = today();
	const read = (name: string) => pastOrToday.safeParse(params.get(name)).data;
	const end = read('end') ?? now;
	const asked = read('start') ?? addDays(end, 1 - defaultDays);
	// A mistyped year must not ask for thousands of years of days.
	const start = asked < EARLIEST ? EARLIEST : asked;
	return {
		today: now,
		/** The first day that holds something. */
		first: [...recordedDates(db, petId)].sort()[0] ?? now,
		start: start > end ? end : start,
		end
	};
}
