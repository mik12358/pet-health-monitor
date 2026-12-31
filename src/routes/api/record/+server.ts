import { json } from '@sveltejs/kit';
import { z } from 'zod';
import { recordFields, type RecordAction } from '#lib/domain/records.js';
import { localDateField } from '#lib/fields.js';
import { m } from '#lib/paraglide/messages.js';
import { getDay } from '#lib/server/services/days.js';
import { requirePet } from '#lib/server/services/pets.js';
import { save } from '#lib/server/services/records.js';
import { today } from '#lib/server/today.js';
import type { RequestHandler } from './$types';

const shape = z.object({
	id: z.string().min(16).max(64),
	date: localDateField,
	action: z.enum(Object.keys(recordFields) as [RecordAction]),
	fields: z.record(z.string(), z.string())
});

/** Saves one change made on a page, and answers with the day as it is now. */
export const POST: RequestHandler = async ({ request }) => {
	const { success, data } = shape.safeParse(await request.json().catch(() => null));
	if (!success) return json({ message: m.error_check_fields() }, { status: 400 });
	// A phone with a fast clock starts the day early. It keeps the record and sends it again.
	if (data.date > today()) return new Response(null, { status: 425 });
	const { db, pet } = requirePet();
	const problem = save(db, pet.id, data, today());
	return json({ ...problem, day: getDay(db, pet.id, data.date) }, { status: problem ? 400 : 200 });
};
