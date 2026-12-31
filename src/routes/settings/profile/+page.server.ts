import { fail, redirect } from '@sveltejs/kit';
import { z } from 'zod';
import { DATA_DIR } from '$app/env/private';
import { resolve } from '$app/paths';
import { conditionStatuses, sexes } from '#lib/domain/options.js';
import { m } from '#lib/paraglide/messages.js';
import { openDatabase } from '#lib/server/db/index.js';
import { checkbox, optionalDate, optionalText, requiredText } from '#lib/fields.js';
import { readForm } from '#lib/server/forms.js';
import * as pets from '#lib/server/services/pets.js';
import { removePhoto, savePhoto } from '#lib/server/services/photos.js';
import { today } from '#lib/server/today.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = () => {
	const { db } = openDatabase();
	const pet = pets.currentPet(db) ?? null;
	return {
		pet,
		conditions: pet ? pets.listConditions(db, pet.id) : [],
		today: today()
	};
};

const profile = z.object({
	name: requiredText(60),
	birthDate: optionalDate,
	birthDateEstimated: checkbox,
	breed: optionalText(80),
	sex: z.enum(['', ...sexes]).transform((value) => value || null),
	neutered: z.enum(['', 'yes', 'no']).transform((value) => (value ? value === 'yes' : null)),
	notes: optionalText(5000)
});

const condition = z.object({
	id: optionalText(36),
	name: requiredText(120),
	diagnosedOn: optionalDate,
	status: z.enum(conditionStatuses),
	notes: optionalText(5000)
});

export const actions: Actions = {
	save: async ({ request }) => {
		const form = await request.formData();
		const photo = form.get('photo');
		form.delete('photo');
		const { data, problem } = readForm(profile, form);
		if (problem) return problem;

		const { db } = openDatabase();
		const isFirst = !pets.currentPet(db);
		let file: string | null = null;
		if (photo instanceof File && photo.size > 0) {
			file = savePhoto(DATA_DIR, new Uint8Array(await photo.arrayBuffer()));
			if (!file) return fail(400, { field: 'photo', message: m.error_photo() });
		}
		const pet = pets.savePet(db, data);
		if (file) {
			pets.setPhoto(db, pet.id, file);
			if (pet.photo) removePhoto(DATA_DIR, pet.photo);
		}
		if (isFirst) redirect(303, resolve('/'));
		return { field: '', done: m.saved() };
	},
	condition: async ({ request }) => {
		const { data, problem } = readForm(condition, await request.formData());
		if (problem) return problem;
		const { db, pet } = pets.requirePet();
		const { id, ...fields } = data;
		pets.saveCondition(db, pet.id, id, fields);
	},
	removeCondition: async ({ request }) => {
		const { data, problem } = readForm(z.object({ id: z.string() }), await request.formData());
		if (problem) return problem;
		const { db, pet } = pets.requirePet();
		pets.removeCondition(db, pet.id, data.id);
	}
};
