import { getLocale, isLocale } from '#lib/paraglide/runtime.js';
import type { Db } from '../db/connect.js';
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
