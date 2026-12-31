import { z } from 'zod';
import { MIN_PASSWORD_LENGTH } from './auth.js';

export const newUser = z.object({
	username: z
		.string()
		.trim()
		.regex(/^[A-Za-z0-9_.]{3,30}$/),
	password: z.string().min(MIN_PASSWORD_LENGTH).max(128)
});
