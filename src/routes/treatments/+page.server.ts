import { fail } from '@sveltejs/kit';
import { z } from 'zod';
import {
	checkbox,
	doseOrUnstated,
	localDateField,
	optionalDate,
	optionalText,
	requiredText,
	timesOrUnstated
} from '#lib/fields.js';
import { m } from '#lib/paraglide/messages.js';
import { readForm } from '#lib/server/forms.js';
import { requirePet } from '#lib/server/services/pets.js';
import * as service from '#lib/server/services/treatments.js';
import { today } from '#lib/server/today.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = () => {
	const { db, pet } = requirePet();
	return {
		today: today(),
		treatments: service.overview(db, pet.id, today()),
		medications: service.listMedications(db)
	};
};

const treatment = z
	.object({
		id: optionalText(64),
		name: requiredText(80),
		kind: z.enum(['medicine', 'supplement']),
		dose: doseOrUnstated,
		unit: z.string().trim().max(30),
		times: timesOrUnstated,
		everyDays: z.coerce.number().int().min(1).max(365),
		startDate: localDateField,
		endDate: optionalDate,
		notes: optionalText(2000)
	})
	.refine((t) => !t.endDate || t.endDate >= t.startDate, { path: ['endDate'] });
const one = z.object({ id: z.string(), startsOn: checkbox });

export const actions: Actions = {
	save: async ({ request }) => {
		const { data, problem } = readForm(treatment, await request.formData());
		if (problem) return problem;
		const { db, pet } = requirePet();
		const { id, ...fields } = data;
		const old = service.overview(db, pet.id, today()).find((t) => t.id === id);
		const isMissing =
			(!fields.dose && (!old || old.dose > 0)) ||
			(!fields.times[0] && (!old || !!old.times[0])) ||
			(!fields.unit && fields.dose > 0);
		if (isMissing) return fail(400, { field: 'dose', message: m.error_check_fields() });
		service.saveTreatment(db, pet.id, id, fields, today());
	},
	startsOn: async ({ request }) => {
		const { data, problem } = readForm(one, await request.formData());
		if (problem) return problem;
		const { db, pet } = requirePet();
		service.setTreatmentStartsOn(db, pet.id, data.id, data.startsOn);
	},
	extend: async ({ request }) => {
		const { data, problem } = readForm(one, await request.formData());
		if (problem) return problem;
		const { db, pet } = requirePet();
		service.extendTreatment(db, pet.id, data.id, 1);
	},
	remove: async ({ request }) => {
		const { data, problem } = readForm(one, await request.formData());
		if (problem) return problem;
		const { db, pet } = requirePet();
		service.removeTreatment(db, pet.id, data.id);
	}
};
