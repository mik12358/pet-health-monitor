import { fail, redirect } from '@sveltejs/kit';
import { z } from 'zod';
import { resolve } from '$app/paths';
import { m } from '#lib/paraglide/messages.js';
import { hasUsers, signIn } from '#lib/server/auth.js';
import { openDatabase } from '#lib/server/db/index.js';
import { Throttle } from '#lib/server/throttle.js';
import type { Actions, PageServerLoad } from './$types';

const FIVE_MINUTES = 5 * 60 * 1000;
const perUser = new Throttle(8, FIVE_MINUTES);
const perAddress = new Throttle(30, FIVE_MINUTES);

const credentials = z.object({
	username: z.string().trim().max(40),
	password: z.string().max(128)
});

export const load: PageServerLoad = ({ locals }) => {
	if (locals.user) redirect(303, resolve('/'));
	if (!hasUsers(openDatabase().db)) redirect(303, resolve('/setup'));
};

export const actions: Actions = {
	default: async (event) => {
		const fields = Object.fromEntries(await event.request.formData());
		const { data } = credentials.safeParse(fields);
		if (!data) return fail(400, { message: m.error_sign_in() });
		const { username: name, password } = data;
		const address = event.getClientAddress();
		const key = `${address} ${name.toLowerCase()}`;

		if (perUser.isBlocked(key) || perAddress.isBlocked(address)) {
			return fail(429, { message: m.error_blocked() });
		}
		// Counted before the slow check, so that many requests at once cannot pass the limit.
		perUser.fail(key);
		perAddress.fail(address);
		if (!(await signIn(event, name, password))) return fail(400, { message: m.error_sign_in() });
		perUser.clear(key);
		perAddress.clear(address);
		redirect(303, resolve('/'));
	}
};
