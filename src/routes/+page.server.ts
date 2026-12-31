import { z } from 'zod';
import { episodeTypes, severities } from '#lib/domain/options.js';
import {
	checkbox,
	grams,
	optionalGrams,
	optionalText,
	optionalWeight,
	readForm
} from '#lib/server/forms.js';
import { mealFields } from '#lib/server/meal-fields.js';
import * as days from '#lib/server/services/days.js';
import { listFoods } from '#lib/server/services/defaults.js';
import { requirePet } from '#lib/server/services/pets.js';
import { setDose } from '#lib/server/services/treatments.js';
import { pastOrToday, today } from '#lib/server/today.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ url }) => {
	const { db, pet } = requirePet();
	const now = today();
	const asked = pastOrToday.safeParse(url.searchParams.get('date'));
	return {
		today: now,
		pet: { name: pet.name, photo: pet.photo, birthDate: pet.birthDate },
		day: days.getDay(db, pet.id, asked.success ? asked.data : now),
		foods: listFoods(db)
	};
};

type Target = ReturnType<typeof requirePet> & { date: string };

/** An action that validates its fields and the day, then saves. */
const save =
	<T extends z.ZodRawShape>(
		shape: T,
		run: (target: Target, fields: z.output<z.ZodObject<T>>) => unknown
	) =>
	async ({ request }: { request: Request }) => {
		const form = await request.formData();
		const day = readForm(z.object({ date: pastOrToday }), form);
		if (day.problem) return day.problem;
		const fields = readForm(z.object(shape), form);
		if (fields.problem) return fields.problem;
		run({ ...requirePet(), date: day.data.date }, fields.data);
	};

const id = z.string().min(1).max(64);

export const actions: Actions = {
	meal: save({ id, on: checkbox }, ({ db, pet, date }, f) =>
		days.setDefaultMeal(db, pet.id, date, f.id, f.on)
	),
	dose: save({ id, slot: id, on: checkbox }, ({ db, pet, date }, f) =>
		setDose(db, pet.id, date, f.id, f.slot, f.on)
	),
	amounts: save(
		{
			mealId: optionalText(64),
			defaultMealId: optionalText(64),
			offered: grams,
			eaten: optionalGrams
		},
		({ db, pet, date }, { offered, eaten, ...target }) =>
			days.setMealAmounts(db, pet.id, date, target, { gramsOffered: offered, gramsEaten: eaten })
	),
	extraMeal: save(mealFields, ({ db, pet, date }, f) => days.addExtraMeal(db, pet.id, date, f)),
	removeMeal: save({ mealId: id }, ({ db, pet, date }, f) =>
		days.removeExtraMeal(db, pet.id, date, f.mealId)
	),
	weight: save({ weight: optionalWeight }, ({ db, pet, date }, f) =>
		days.setWeight(db, pet.id, date, f.weight)
	),
	note: save({ id, on: checkbox }, ({ db, pet, date }, f) =>
		days.setDefaultNote(db, pet.id, date, f.id, f.on)
	),
	freeNote: save({ text: optionalText(5000) }, ({ db, pet, date }, f) =>
		days.setFreeNote(db, pet.id, date, f.text)
	),
	episode: save(
		{
			type: z.enum(episodeTypes),
			time: z
				.string()
				.regex(/^([01]\d|2[0-3]):[0-5]\d$|^$/)
				.transform((value) => value || null),
			severity: z.enum(['', ...severities]).transform((value) => value || null),
			notes: optionalText(1000)
		},
		({ db, pet, date }, f) => days.addEpisode(db, pet.id, date, f)
	),
	removeEpisode: save({ id }, ({ db, pet }, f) => days.removeEpisode(db, pet.id, f.id)),
	confirm: save({}, ({ db, pet, date }) => days.confirmDay(db, pet.id, date))
};
