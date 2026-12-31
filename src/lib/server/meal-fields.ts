import { z } from 'zod';
import { foodKinds, moments } from '#lib/domain/options.js';
import { grams, requiredText } from './forms.js';

export const mealFields = {
	food: requiredText(80),
	kind: z.enum(foodKinds),
	grams,
	moment: z.enum(['', ...moments]).transform((value) => value || null)
};
