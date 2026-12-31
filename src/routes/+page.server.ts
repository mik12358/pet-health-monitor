import { fail } from '@sveltejs/kit';
import { APP_TIMEZONE } from '$app/env/private';
import { isAction, recordFields } from '#lib/domain/records.js';
import * as days from '#lib/server/services/days.js';
import { listFoods } from '#lib/server/services/defaults.js';
import { requirePet } from '#lib/server/services/pets.js';
import { save } from '#lib/server/services/records.js';
import { pastOrToday, today } from '#lib/server/today.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ url }) => {
	const { db, pet } = requirePet();
	const now = today();
	const asked = pastOrToday.safeParse(url.searchParams.get('date'));
	return {
		today: now,
		timeZone: APP_TIMEZONE,
		pet: { name: pet.name, photo: pet.photo, birthDate: pet.birthDate },
		day: days.getDay(db, pet.id, asked.success ? asked.data : now),
		foods: listFoods(db)
	};
};

/** Used until the scripts of the page are ready. After that the page sends its records itself. */
export const actions: Actions = Object.fromEntries(
	Object.keys(recordFields)
		.filter(isAction)
		.map((action) => [
			action,
			async ({ request }) => {
				const { date, ...fields } = Object.fromEntries(await request.formData()) as Record<
					string,
					string
				>;
				if (!pastOrToday.safeParse(date).success) return fail(400);
				const { db, pet } = requirePet();
				const problem = save(
					db,
					pet.id,
					{ id: crypto.randomUUID(), date, action, fields },
					today()
				);
				if (problem) return fail(400, problem);
			}
		])
);
