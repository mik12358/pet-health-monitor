import { APP_TIMEZONE } from '$app/env/private';
import { localDate } from '#lib/domain/dates.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = () => ({ today: localDate(new Date(), APP_TIMEZONE) });
