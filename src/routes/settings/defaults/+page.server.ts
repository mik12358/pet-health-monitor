import { z } from 'zod';
import { checkbox, readForm, requiredText } from '#lib/server/forms.js';
import { mealFields } from '#lib/server/meal-fields.js';
import * as defaults from '#lib/server/services/defaults.js';
import { requirePet } from '#lib/server/services/pets.js';
import { today } from '#lib/server/today.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = () => {
	const { db, pet } = requirePet();
	return {
		meals: defaults.mealsOn(db, pet.id, today()),
		notes: defaults.notesOn(db, pet.id, today()),
		foods: defaults.listFoods(db)
	};
};

const meal = z.object({ id: z.string().optional(), ...mealFields });
const note = z.object({ id: z.string().optional(), text: requiredText(200) });
const item = z.object({ id: z.string(), type: z.enum(['meal', 'note']), startsOn: checkbox });

export const actions: Actions = {
	meal: async ({ request }) => {
		const { data, problem } = readForm(meal, await request.formData());
		if (problem) return problem;
		const { db, pet } = requirePet();
		const { id, ...fields } = data;
		if (id) defaults.editMeal(db, pet.id, id, fields, today());
		else defaults.addMeal(db, pet.id, { ...fields, startsOn: true });
	},
	note: async ({ request }) => {
		const { data, problem } = readForm(note, await request.formData());
		if (problem) return problem;
		const { db, pet } = requirePet();
		if (data.id) defaults.editNote(db, pet.id, data.id, data.text, today());
		else defaults.addNote(db, pet.id, data.text, true);
	},
	startsOn: async ({ request }) => {
		const { data, problem } = readForm(item, await request.formData());
		if (problem) return problem;
		const { db, pet } = requirePet();
		defaults.setStartsOn(db, pet.id, data.type, data.id, data.startsOn);
	},
	remove: async ({ request }) => {
		const { data, problem } = readForm(item, await request.formData());
		if (problem) return problem;
		const { db, pet } = requirePet();
		defaults.removeDefault(db, pet.id, data.type, data.id, today());
	}
};
