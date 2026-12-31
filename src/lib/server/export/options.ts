import { addDays } from '#lib/domain/dates.js';
import { isLocale, getLocale } from '#lib/paraglide/runtime.js';
import type { Db } from '../db/connect.js';
import { recordedDates } from '../import/save.js';
import { today } from '../today.js';
import { sections } from './markdown.js';
import { localDateField } from '../forms.js';

/** The period, language and sections in an address. Anything missing or wrong gets a default. */
export function exportOptions(db: Db, petId: string, params: URLSearchParams) {
	const now = today();
	const read = (name: string) => localDateField.safeParse(params.get(name)).data;
	const first = [...recordedDates(db, petId)].sort()[0] ?? now;
	const end = read('end') ?? now;
	const start = read('start') ?? addDays(now, -89);
	const language = params.get('language');
	const chosen = sections.filter((section) => params.getAll('section').includes(section));
	return {
		first,
		today: now,
		end,
		start: start > end ? end : start,
		language: isLocale(language) ? language : getLocale(),
		sections: chosen.length ? chosen : [...sections]
	};
}
