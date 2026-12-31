import { getLocale, isLocale } from '#lib/paraglide/runtime.js';
import type { LocalDate } from '#lib/domain/dates.js';
import type { Month } from '#lib/domain/months.js';
import type { Db } from '../db/connect.js';
import { recordedDates } from '../import/save.js';
import { readPeriod } from '../period.js';
import { sections } from './markdown.js';

/** The period, language and sections in an address. */
export function exportOptions(db: Db, petId: string, params: URLSearchParams) {
	const language = params.get('language');
	const chosen = sections.filter((section) => params.getAll('section').includes(section));
	return {
		...readPeriod(db, petId, params, 90),
		language: isLocale(language) ? language : getLocale(),
		sections: chosen.length ? chosen : [...sections]
	};
}

/** The months that hold something, oldest first. Nothing after `today` is part of them. */
export function recordedMonths(db: Db, petId: string, today: LocalDate): Month[] {
	const dates = [...recordedDates(db, petId)].filter((date) => date <= today);
	return [...new Set(dates.map((date) => date.slice(0, 7)))].sort();
}

/** The months and language of a PDF. Months without data are left out. */
export function pdfOptions(db: Db, petId: string, params: URLSearchParams, today: LocalDate) {
	const language = params.get('language');
	const asked = params.getAll('month');
	return {
		months: recordedMonths(db, petId, today).filter((month) => asked.includes(month)),
		language: isLocale(language) ? language : getLocale()
	};
}
