import { redirect } from '@sveltejs/kit';
import { resolve } from '$app/paths';
import { signOut } from '#lib/server/auth.js';
import type { Actions } from './$types';

export const actions: Actions = {
	signOut: async (event) => {
		await signOut(event);
		redirect(303, resolve('/login'));
	}
};
