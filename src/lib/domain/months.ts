import { addDays, type LocalDate } from './dates.js';

/** A calendar month, as YYYY-MM. */
export type Month = string;

/** The first and last day of a month. The last is never after `today`. */
export function monthBounds(month: Month, today: LocalDate) {
	const start = `${month}-01`;
	const last = addDays(`${addDays(start, 31).slice(0, 7)}-01`, -1);
	return { start, end: last > today ? today : last };
}

/** Formats a month for people, such as "dicembre 2026". */
export function formatMonth(month: Month, locale: string): string {
	return new Intl.DateTimeFormat(locale, {
		month: 'long',
		year: 'numeric',
		timeZone: 'UTC'
	}).format(new Date(`${month}-01T00:00:00Z`));
}
