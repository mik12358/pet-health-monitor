import { APP_TIMEZONE, DATA_DIR } from '$app/env/private';
import { backupTime, createBackup, listBackups } from '#lib/server/backups.js';
import { openDatabase } from '#lib/server/db/index.js';
import { today } from '#lib/server/today.js';
import type { Actions, PageServerLoad } from './$types';

const TWO_DAYS = 2 * 24 * 60 * 60 * 1000;

export const load: PageServerLoad = () => {
	const backups = listBackups(DATA_DIR).map((date) => ({ date, at: backupTime(DATA_DIR, date) }));
	return {
		timeZone: APP_TIMEZONE,
		backups,
		isOld: !!backups[0] && Date.now() - backups[0].at.getTime() > TWO_DAYS
	};
};

export const actions: Actions = {
	default: () => {
		createBackup(openDatabase().client, DATA_DIR, today());
		return { done: true };
	}
};
