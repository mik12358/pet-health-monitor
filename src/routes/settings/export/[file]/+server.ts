import { error } from '@sveltejs/kit';
import { inLanguage } from '#lib/server/export/language.js';
import { toMarkdown } from '#lib/server/export/markdown.js';
import { exportOptions } from '#lib/server/export/options.js';
import { template, toCsv, toJson } from '#lib/server/export/tables.js';
import { requirePet } from '#lib/server/services/pets.js';
import { today } from '#lib/server/today.js';
import { version } from '../../../../../package.json';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = ({ params, url }) => {
	const { db, pet } = requirePet();
	const file = (type: string, name: string, content: string) =>
		new Response(content, {
			headers: {
				'content-type': `${type}; charset=utf-8`,
				'content-disposition': `attachment; filename="pet-health-${name}"`,
				'cache-control': 'no-store'
			}
		});
	switch (params.file) {
		case 'record.md': {
			const options = exportOptions(db, pet.id, url.searchParams);
			const text = inLanguage(options.language, () =>
				toMarkdown(db, pet, options, options.sections)
			);
			return file('text/markdown', `${options.start}_${options.end}.md`, text);
		}
		case 'days.csv':
			return file('text/csv', `${today()}.csv`, toCsv(db, pet));
		case 'data.json':
			return file('application/json', `${today()}.json`, toJson(db, pet, version));
		case 'template.csv':
			return file('text/csv', 'template.csv', template());
	}
	error(404);
};
