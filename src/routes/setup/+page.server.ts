import { redirect } from '@sveltejs/kit';
import { resolve } from '$app/paths';
import { createUser, hasUsers, MIN_PASSWORD_LENGTH, signIn } from '#lib/server/auth.js';
import { openDatabase } from '#lib/server/db/index.js';
import { readForm } from '#lib/server/forms.js';
import { newUser } from '#lib/server/new-user.js';
import type { Actions, PageServerLoad } from './$types';

const closeWhenDone = () => {
	if (hasUsers(openDatabase().db)) redirect(303, resolve('/login'));
};

export const load: PageServerLoad = () => {
	closeWhenDone();
	return { minLength: MIN_PASSWORD_LENGTH };
};

export const actions: Actions = {
	default: async (event) => {
		closeWhenDone();
		const { data, problem } = readForm(newUser, await event.request.formData());
		if (problem) return problem;
		const { db } = openDatabase();
		await createUser(db, data.username, data.password, { onlyIfFirst: true });
		await signIn(event, data.username, data.password);
		redirect(303, resolve('/'));
	}
};
