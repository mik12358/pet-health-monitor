import { fail } from '@sveltejs/kit';
import type { z } from 'zod';
import { problemOf } from '#lib/fields.js';

/** Validates a submitted form. */
export function readForm<T extends z.ZodType>(schema: T, form: FormData) {
	const result = schema.safeParse(Object.fromEntries(form));
	if (result.success) return { data: result.data, problem: null } as const;
	return { data: null, problem: fail(400, problemOf(result.error)) } as const;
}
