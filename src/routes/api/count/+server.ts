import { error, json } from '@sveltejs/kit';
import { z } from 'zod';
import { count } from '#lib/server/services/days.js';
import { requirePet } from '#lib/server/services/pets.js';
import { pastOrToday } from '#lib/server/today.js';
import type { RequestHandler } from './$types';

const tap = z.object({
	date: pastOrToday,
	counter: z.enum(['pee', 'poop']),
	action: z.enum(['add', 'remove', 'none']),
	id: z.string().min(16).max(64)
});

export const POST: RequestHandler = async ({ request }) => {
	const { success, data } = tap.safeParse(await request.json().catch(() => null));
	if (!success) error(400);
	const { db, pet } = requirePet();
	return json({ count: count(db, pet.id, data.date, data.counter, data.action, data.id) });
};
