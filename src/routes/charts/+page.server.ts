import { readPeriod } from '#lib/server/period.js';
import { chartData } from '#lib/server/services/charts.js';
import { requirePet } from '#lib/server/services/pets.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ url }) => {
	const { db, pet } = requirePet();
	const period = readPeriod(db, pet.id, url.searchParams, 30);
	return { period, charts: chartData(db, pet.id, period.start, period.end, period.today) };
};
