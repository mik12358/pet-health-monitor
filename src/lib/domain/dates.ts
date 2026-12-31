/** A calendar date without a time, as YYYY-MM-DD. */
export type LocalDate = string;

/** The calendar date at `instant` in `timeZone`. */
export function localDate(instant: Date, timeZone: string): LocalDate {
	const parts = new Intl.DateTimeFormat('en-US', {
		timeZone,
		year: 'numeric',
		month: '2-digit',
		day: '2-digit'
	}).formatToParts(instant);
	const get = (type: string) => parts.find((part) => part.type === type)?.value;
	return `${get('year')}-${get('month')}-${get('day')}`;
}

/** Formats a date for people, such as "giovedì 31 dicembre". */
export function formatDate(date: LocalDate, locale: string): string {
	return new Intl.DateTimeFormat(locale, {
		weekday: 'long',
		day: 'numeric',
		month: 'long',
		timeZone: 'UTC'
	}).format(new Date(`${date}T00:00:00Z`));
}

export function isLocalDate(text: string): boolean {
	if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
	const date = new Date(`${text}T00:00:00Z`);
	return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === text;
}

export function addDays(date: LocalDate, days: number): LocalDate {
	const result = new Date(`${date}T00:00:00Z`);
	result.setUTCDate(result.getUTCDate() + days);
	return result.toISOString().slice(0, 10);
}

/** Complete years and remaining months between birth and `today`. */
export function age(birth: LocalDate, today: LocalDate) {
	const [y1, m1, d1] = birth.split('-').map(Number);
	const [y2, m2, d2] = today.split('-').map(Number);
	const months = Math.max(0, (y2 - y1) * 12 + (m2 - m1) - (d2 < d1 ? 1 : 0));
	return { years: Math.floor(months / 12), months: months % 12 };
}

/** Formats a date in a compact way, such as "28 dic 2026". */
export function formatShortDate(date: LocalDate, locale: string): string {
	return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' }).format(
		new Date(`${date}T00:00:00Z`)
	);
}

/** Formats the day and the month only, such as "28 dic". */
export function formatDayMonth(date: LocalDate, locale: string): string {
	return new Intl.DateTimeFormat(locale, {
		day: 'numeric',
		month: 'short',
		timeZone: 'UTC'
	}).format(new Date(`${date}T00:00:00Z`));
}
