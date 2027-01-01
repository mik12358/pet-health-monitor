import { z } from 'zod';
import { checkbox, mealFields, optionalSwitch, requiredText } from '#lib/fields.js';
import { episodeTypeOf } from '#lib/labels.js';
import { readForm } from '#lib/server/forms.js';
import * as defaults from '#lib/server/services/defaults.js';
import { requirePet } from '#lib/server/services/pets.js';
import { today } from '#lib/server/today.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = () => {
	const { db, pet } = requirePet();
	return {
		meals: defaults.mealsOn(db, pet.id, today()),
		notes: defaults.notesOn(db, pet.id, today()),
		episodes: defaults.listEpisodes(db, pet.id),
		foods: defaults.listFoods(db)
	};
};

const meal = z.object({ id: z.string().optional(), ...mealFields, startsOn: optionalSwitch });
const note = z.object({
	id: z.string().optional(),
	text: requiredText(200),
	startsOn: optionalSwitch
});
const episode = z.object({ type: requiredText(60) });
const item = z.object({ id: z.string(), type: z.enum(['meal', 'note']), startsOn: checkbox });

export const actions: Actions = {
	meal: async ({ request }) => {
		const { data, problem } = readForm(meal, await request.formData());
		if (problem) return problem;
		const { db, pet } = requirePet();
		const { id, ...fields } = data;
		if (id) defaults.editMeal(db, pet.id, id, fields, today());
		else defaults.addMeal(db, pet.id, { ...fields, startsOn: fields.startsOn ?? true });
	},
	note: async ({ request }) => {
		const { data, problem } = readForm(note, await request.formData());
		if (problem) return problem;
		const { db, pet } = requirePet();
		if (data.id) defaults.editNote(db, pet.id, data.id, data, today());
		else defaults.addNote(db, pet.id, data.text, data.startsOn ?? true);
	},
	episode: async ({ request }) => {
		const { data, problem } = readForm(episode, await request.formData());
		if (problem) return problem;
		const { db, pet } = requirePet();
		defaults.addEpisodeType(db, pet.id, episodeTypeOf(data.type));
	},
	removeEpisode: async ({ request }) => {
		const { data, problem } = readForm(z.object({ id: z.string() }), await request.formData());
		if (problem) return problem;
		const { db, pet } = requirePet();
		defaults.removeEpisodeType(db, pet.id, data.id);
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
