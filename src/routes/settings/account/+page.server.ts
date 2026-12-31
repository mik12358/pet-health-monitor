import { fail } from '@sveltejs/kit';
import { asc } from 'drizzle-orm';
import { z } from 'zod';
import { m } from '#lib/paraglide/messages.js';
import { changePassword, createUser, MIN_PASSWORD_LENGTH } from '#lib/server/auth.js';
import { openDatabase } from '#lib/server/db/index.js';
import { user } from '#lib/server/db/schema.js';
import { readForm } from '#lib/server/forms.js';
import { newUser } from '#lib/server/new-user.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = () => ({
	minLength: MIN_PASSWORD_LENGTH,
	people: openDatabase()
		.db.select({ id: user.id, name: user.name })
		.from(user)
		.orderBy(asc(user.createdAt))
		.all()
});

const passwords = z.object({
	current: z.string().max(128),
	next: z.string().min(MIN_PASSWORD_LENGTH).max(128)
});

export const actions: Actions = {
	add: async ({ request }) => {
		const { data, problem } = readForm(newUser, await request.formData());
		if (problem) return problem;
		if (!(await createUser(openDatabase().db, data.username, data.password))) {
			return fail(400, { field: 'username', message: m.error_username_taken() });
		}
		return { field: 'username', done: m.person_added({ name: data.username }) };
	},
	password: async (event) => {
		const { data, problem } = readForm(passwords, await event.request.formData());
		if (problem) return problem;
		if (!(await changePassword(event, data.current, data.next))) {
			return fail(400, { field: 'current', message: m.error_password_current() });
		}
		return { field: 'current', done: m.password_changed() };
	}
};
