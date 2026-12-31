import { fail } from '@sveltejs/kit';
import { z } from 'zod';
import { m } from '#lib/paraglide/messages.js';
import { isLocalDate } from '#lib/domain/dates.js';
import { parseWeight } from '#lib/domain/weight.js';

/** An empty field becomes null: "not recorded". */
export const optionalText = (max: number) =>
	z
		.string()
		.trim()
		.max(max)
		.optional()
		.transform((value) => value || null);

export const requiredText = (max: number) => z.string().trim().min(1).max(max);
export const checkbox = z
	.string()
	.optional()
	.transform((value) => value === 'on' || value === 'true');
export const localDateField = z.string().refine(isLocalDate);
export const optionalDate = z
	.string()
	.optional()
	.transform((value) => value || null)
	.refine((value) => value === null || isLocalDate(value));

const decimal = (value: string) => Number(value.trim().replace(',', '.'));
export const grams = z.string().min(1).transform(decimal).pipe(z.number().positive().max(2000));
export const optionalGrams = z
	.string()
	.optional()
	.transform((value) => (value?.trim() ? decimal(value) : null))
	.pipe(z.number().min(0).max(2000).nullable());
export const doseAmount = z
	.string()
	.min(1)
	.transform(decimal)
	.pipe(z.number().positive().max(100_000));
/** Times of day in one field, such as "08:00,20:00". They come back sorted, without repeats. */
export const timesOfDay = z
	.string()
	.transform((value) => [...new Set(value.split(',').filter(Boolean))].sort())
	.pipe(
		z
			.array(z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/))
			.min(1)
			.max(12)
	);
export const optionalWeight = z.string().transform((value, context) => {
	if (!value.trim()) return null;
	const parsed = parseWeight(value);
	if (parsed === null) context.addIssue({ code: 'custom', message: 'weight' });
	return parsed;
});

/** Validates a submitted form. `field` names the first field that is wrong. */
export function readForm<T extends z.ZodType>(schema: T, form: FormData) {
	const result = schema.safeParse(Object.fromEntries(form));
	if (result.success) return { data: result.data, problem: null } as const;
	const field = String(result.error.issues[0]?.path[0] ?? '');
	return { data: null, problem: fail(400, { field, message: messageFor(field) }) } as const;
}

function messageFor(field: string) {
	if (field === 'endDate') return m.error_dates();
	if (field === 'weight') return m.error_weight();
	if (field === 'password' || field === 'next') return m.error_password_short();
	if (field === 'username') return m.error_username();
	return m.error_check_fields();
}
