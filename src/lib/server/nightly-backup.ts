import { APP_TIMEZONE, DATA_DIR } from '$app/env/private';
import { createBackup, isBackupDue } from './backups.js';
import { openDatabase } from './db/index.js';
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
		createBackup(openDatabase().client, DATA_DIR, today());
	} catch (error) {
		console.error('Backup failed, it will be tried again:', error);
	}
}

export function startNightlyBackups() {
	backupIfDue();
	setInterval(backupIfDue, EVERY).unref();
}
