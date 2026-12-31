import { daysBetween } from './cycle.js';
import { addDays, type LocalDate } from './dates.js';

export type Bucket = { start: LocalDate; end: LocalDate };
type Values = (number | null)[];

export function daysOf(start: LocalDate, end: LocalDate): LocalDate[] {
	return Array.from({ length: daysBetween(start, end) + 1 }, (_, i) => addDays(start, i));
}

/** The Monday of the week that holds `date`. */
export function mondayOf(date: LocalDate): LocalDate {
	const weekday = new Date(`${date}T00:00:00Z`).getUTCDay();
	return addDays(date, -((weekday + 6) % 7));
}

/** Weeks from Monday to Sunday. The first and the last are cut at the edges of the period. */
export function weeksOf(start: LocalDate, end: LocalDate): Bucket[] {
	const weeks: Bucket[] = [];
	for (let monday = mondayOf(start); monday <= end; monday = addDays(monday, 7)) {
		const sunday = addDays(monday, 6);
		weeks.push({ start: monday < start ? start : monday, end: sunday > end ? end : sunday });
	}
	return weeks;
}

/** The mean of what was recorded, null when nothing was. */
export function mean(values: Values): number | null {
	const known = values.filter((value) => value !== null);
	return known.length ? known.reduce((a, b) => a + b, 0) / known.length : null;
}

/**
 * The mean of the last `window` days for each day. The first `window - 1` values only feed the
 * others. With fewer than three recorded days there is no mean, because it would mislead.
 */
export function movingAverage(values: Values, window = 7): Values {
	return values.slice(window - 1).map((_, i) => {
		const recent = values.slice(i, i + window);
		return recent.filter((value) => value !== null).length < 3 ? null : mean(recent);
	});
}
