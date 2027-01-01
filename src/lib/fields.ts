// The fields of the forms. The browser checks them too, because it may have no connection.
import { z } from 'zod';
import { m } from '#lib/paraglide/messages.js';
import { isLocalDate } from './domain/dates.js';
import { foodKinds, moments, TIME } from './domain/options.js';
import { parseWeight } from './domain/weight.js';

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
/** Nothing when the form does not ask, as on a page opened before an update. */
export const optionalSwitch = z
	.enum(['true', 'false'])
	.optional()
	.transform((value) => (value ? value === 'true' : undefined));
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
	.pipe(z.array(z.string().regex(TIME)).min(1).max(12));
/** Left empty for an imported treatment whose diary did not say them. */
export const doseOrUnstated = z.union([z.literal('').transform(() => 0), doseAmount]);
export const timesOrUnstated = z.union([z.literal('').transform(() => ['']), timesOfDay]);
export const optionalWeight = z.string().transform((value, context) => {
	if (!value.trim()) return null;
	const parsed = parseWeight(value);
	if (parsed === null) context.addIssue({ code: 'custom', message: 'weight' });
	return parsed;
});

export const mealFields = {
	food: requiredText(80),
	kind: z.enum(foodKinds),
	grams,
	moment: z
		.union([z.enum(['', ...moments]), z.string().regex(TIME)])
		.transform((value) => value || null)
};

/** What is wrong with the first field that fails. `field` is its name. */
export function problemOf(error: z.ZodError) {
	const field = String(error.issues[0]?.path[0] ?? '');
	return { field, message: messageFor(field) };
}

function messageFor(field: string) {
	if (field === 'endDate') return m.error_dates();
	if (field === 'weight') return m.error_weight();
	if (field === 'password' || field === 'next') return m.error_password_short();
	if (field === 'username') return m.error_username();
	return m.error_check_fields();
}
