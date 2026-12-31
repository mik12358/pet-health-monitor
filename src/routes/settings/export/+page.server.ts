import { inLanguage } from '#lib/server/export/language.js';
import { sections, toMarkdown } from '#lib/server/export/markdown.js';
import { exportOptions, recordedMonths } from '#lib/server/export/options.js';
import { requirePet } from '#lib/server/services/pets.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ url }) => {
	const { db, pet } = requirePet();
	const options = exportOptions(db, pet.id, url.searchParams);
	return {
		options,
		months: recordedMonths(db, pet.id, options.today),
		sections,
		markdown: inLanguage(options.language, () => toMarkdown(db, pet, options, options.sections))
	};
};
