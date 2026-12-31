import { APP_TIMEZONE, DATA_DIR } from '$app/env/private';
import { createBackup, isBackupDue } from './backups.js';
import { openDatabase } from './db/index.js';
import { closeDays } from './services/days.js';
import { currentPet } from './services/pets.js';
import { today } from './today.js';

const EVERY = 10 * 60 * 1000;

const hourNow = () =>
	Number(
		new Intl.DateTimeFormat('en-GB', {
			hour: '2-digit',
			hourCycle: 'h23',
			timeZone: APP_TIMEZONE
		}).format()
	);

function backupIfDue() {
	try {
		if (!isBackupDue(DATA_DIR, today(), hourNow())) return;
		// Before the first set-up there is nothing to keep, and an empty copy would look like a backup.
		if (!currentPet(openDatabase().db)) return;
		createBackup(openDatabase().client, DATA_DIR, today());
	} catch (error) {
		console.error('Backup failed, it will be tried again:', error);
	}
}

function keepUp() {
	try {
		closeDays(openDatabase().db, today());
	} catch (error) {
		console.error('Completing the past days failed, it will be tried again:', error);
	}
	backupIfDue(); // after, so that the copy has them
}

/** Completes the days that are over and makes the nightly backup. */
export function startHousekeeping() {
	keepUp();
	setInterval(keepUp, EVERY).unref();
}
