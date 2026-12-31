import { error } from '@sveltejs/kit';
import { m } from '#lib/paraglide/messages.js';
import { inLanguage } from '#lib/server/export/language.js';
import { toMarkdown } from '#lib/server/export/markdown.js';
import { exportOptions, pdfOptions } from '#lib/server/export/options.js';
import { toPdf } from '#lib/server/export/pdf.js';
import { template, toCsv, toJson } from '#lib/server/export/tables.js';
import { requirePet } from '#lib/server/services/pets.js';
import { today } from '#lib/server/today.js';
import { version } from '../../../../../package.json';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ params, url }) => {
	const { db, pet } = requirePet();
	const file = (type: string, name: string, content: string | Uint8Array<ArrayBuffer>) =>
		new Response(content, {
			headers: {
				'content-type': type.startsWith('text/') ? `${type}; charset=utf-8` : type,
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
		case 'report.pdf': {
			const { months, language } = pdfOptions(db, pet.id, url.searchParams, today());
			if (!months.length) error(400, m.pdf_choose());
			const pdf = await toPdf(db, pet, months, today(), language);
			const last = months.length > 1 ? `_${months[months.length - 1]}` : '';
			return file('application/pdf', `${months[0]}${last}.pdf`, new Uint8Array(pdf));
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
