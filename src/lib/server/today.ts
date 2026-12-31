import { APP_TIMEZONE } from '$app/env/private';
import { localDate } from '#lib/domain/dates.js';
import { localDateField, optionalDate } from '#lib/fields.js';

/** Today where the cat lives, whatever the clock of the server or the phone says. */
export const today = () => localDate(new Date(), APP_TIMEZONE);

export const optionalPast = optionalDate.refine((date) => date === null || date <= today());

export const pastOrToday = localDateField.refine((date) => date <= today());
