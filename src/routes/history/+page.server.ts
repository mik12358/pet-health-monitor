import { daysOf } from '#lib/domain/charts.js';
import { addDays } from '#lib/domain/dates.js';
import { markOf } from '#lib/server/services/charts.js';
import { notesOf, recordedDays } from '#lib/server/services/history.js';
import { requirePet } from '#lib/server/services/pets.js';
import { pastOrToday, today } from '#lib/server/today.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ url, cookies }) => {
	const { db, pet } = requirePet();
	const now = today();
	const asked = pastOrToday.safeParse(`${url.searchParams.get('month')}-01`);
	const start = asked.success ? asked.data : `${now.slice(0, 7)}-01`;
	const nextMonth = `${addDays(start, 31).slice(0, 7)}-01`;
	const lastDay = addDays(nextMonth, -1);
	const end = lastDay > now ? now : lastDay;
	const recorded = new Map(recordedDays(db, pet.id, start, end).map((day) => [day.date, day]));
	return {
		showFood: cookies.get('history-food') === '1',
		start,
		lastDay,
		previous: addDays(start, -1).slice(0, 7),
		next: nextMonth > now ? null : nextMonth.slice(0, 7),
		days: daysOf(start, end).map((date) => {
			const day = recorded.get(date);
			return {
				date,
				mark: markOf(day),
				confirmed: day?.confirmed ?? false,
				pee: day?.pee ?? null,
				poop: day?.poop ?? null,
				weight: day?.weight ?? null,
				meals: day?.meals ?? [],
				episodes: day?.episodes ?? [],
				notes: day ? notesOf(day) : []
			};
		})
	};
};
