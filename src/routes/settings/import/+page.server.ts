import { fail } from '@sveltejs/kit';
import { z } from 'zod';
import {
	cellText,
	detectDateOrder,
	guessFields,
	importFields,
	toDays,
	type ImportField
} from '#lib/domain/import.js';
import { m } from '#lib/paraglide/messages.js';
import { MAX_FILE_BYTES, readTables, type FileProblem } from '#lib/server/import/read-table.js';
import * as imports from '#lib/server/import/save.js';
import { planTreatments } from '#lib/server/import/treatments.js';
import { requirePet } from '#lib/server/services/pets.js';
import { treatments } from '#lib/server/services/treatments.js';
import { today } from '#lib/server/today.js';
import type { Actions, PageServerLoad } from './$types';

const problems: Record<FileProblem, () => string> = {
	too_big: m.file_too_big,
	old_excel: m.file_old_excel,
	unreadable: m.file_unreadable,
	empty: m.file_empty
};
const SHOWN = 15;

export const load: PageServerLoad = () => {
	const { db, pet } = requirePet();
	return {
		imports: imports.listImports(db, pet.id),
		undoable: imports.lastImport(db, pet.id)?.id ?? null
	};
};

const choices = z.object({
	sheet: z.coerce.number().int().min(0).catch(0),
	order: z.enum(['dmy', 'mdy']).nullable().catch(null),
	policy: z.enum(imports.policies).catch('skip')
});

/** Reads the file and applies the choices made so far. The file comes along with every request. */
async function read(request: Request) {
	const form = await request.formData();
	const file = form.get('file');
	if (!(file instanceof File) || !file.size) return { message: m.import_failed() };
	if (file.size > MAX_FILE_BYTES) return { message: m.file_too_big() };
	const tables = await readTables(new Uint8Array(await file.arrayBuffer()));
	if (typeof tables === 'string') return { message: problems[tables]() };

	const { db, pet } = requirePet();
	const { sheet, order: chosenOrder, policy } = choices.parse(Object.fromEntries(form));
	const index = sheet < tables.length ? sheet : 0;
	const table = tables[index];
	const guessed = guessFields(table, imports.knownMapping(db, pet.id));
	const fields = table.headers.map((_, i): ImportField => {
		const chosen = form.get(`column-${i}`);
		return importFields.find((field) => field === chosen) ?? guessed[i];
	});
	const dates = table.rows.map(({ cells }) => cells[fields.indexOf('date')] ?? null);
	const order = chosenOrder ?? detectDateOrder(dates);
	const result = fields.includes('date')
		? toDays(table, fields, order, today())
		: { days: [], problems: [], mergedRows: 0 };
	return {
		db,
		pet,
		tables,
		table,
		index,
		fields,
		order,
		policy,
		fileName: file.name.slice(0, 200),
		...result
	};
}

export const actions: Actions = {
	preview: async ({ request }) => {
		const found = await read(request);
		if ('message' in found) return fail(400, { message: found.message });
		const { db, pet, tables, table, index, fields, order, policy, days } = found;
		const now = today();
		const recorded = imports.recordedDates(db, pet.id);
		const existing = days.filter(({ date }) => recorded.has(date)).length;
		const todo = policy === 'skip' ? days.filter(({ date }) => !recorded.has(date)) : days;
		const plan = planTreatments(treatments(db, pet.id), todo, days, now);
		const known = new Map<string, { name: string; doses: number }>();
		for (const { treatmentId, name } of plan.doses) {
			const one = known.get(treatmentId) ?? { name, doses: 0 };
			known.set(treatmentId, { name, doses: one.doses + 1 });
		}
		return {
			preview: {
				sheets: tables.map(({ name }) => name),
				sheet: index,
				order,
				policy,
				columns: table.headers.map((header, i) => ({
					header,
					field: fields[i],
					example: table.rows
						.map(({ cells }) => cellText(cells[i] ?? null))
						.filter(Boolean)
						.slice(0, 3)
						.join(', ')
						.slice(0, 80)
				})),
				total: days.length,
				toSave: todo.length,
				newTreatments: plan.treatments.map(({ name, startDate, endDate, doses }) => ({
					name,
					startDate,
					endDate,
					doses: doses.length
				})),
				knownTreatments: [...known.values()],
				daysWithoutDoses: days.filter((day) => day.doses.length && !todo.includes(day)).length,
				existing,
				start: days.at(0)?.date ?? '',
				end: days.at(-1)?.date ?? '',
				mergedRows: found.mergedRows,
				problemRows: new Set(found.problems.map(({ row }) => row)).size,
				problems: found.problems.slice(0, SHOWN),
				moreProblems: Math.max(0, found.problems.length - SHOWN),
				days: days.slice(0, SHOWN)
			}
		};
	},
	import: async ({ request }) => {
		const found = await read(request);
		if ('message' in found) return fail(400, { message: found.message });
		const { db, pet, table, fields, fileName, days, policy } = found;
		if (!days.length) return fail(400, { message: m.import_nothing() });
		const mapping = Object.fromEntries(table.headers.map((header, i) => [header, fields[i]]));
		const saved = imports.saveImport(db, pet.id, { fileName, mapping }, days, policy, today());
		return { done: m.import_done({ days: saved.days }) };
	},
	undo: async ({ request }) => {
		const id = (await request.formData()).get('id');
		const { db, pet } = requirePet();
		if (typeof id === 'string' && imports.undoImport(db, pet.id, id)) {
			return { done: m.import_undone() };
		}
	}
};
