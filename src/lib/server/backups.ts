import { cpSync, existsSync, mkdirSync, readdirSync, renameSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import type Database from 'better-sqlite3';

const KEPT = 30;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const folder = (dataDir: string) => join(dataDir, 'backups', 'daily');

/** Dates that have a backup, the latest first. */
export function listBackups(dataDir: string): string[] {
	if (!existsSync(folder(dataDir))) return [];
	return readdirSync(folder(dataDir))
		.filter((name) => DATE.test(name))
		.sort()
		.reverse();
}

export function backupTime(dataDir: string, date: string) {
	return statSync(join(folder(dataDir), date, 'pet-health.db')).mtime;
}

/** Copies the database and the photos. A second backup on the same date replaces the first. */
export function createBackup(client: Database.Database, dataDir: string, date: string) {
	const target = join(folder(dataDir), date);
	const unfinished = `${target}.unfinished`;
	rmSync(unfinished, { recursive: true, force: true });
	mkdirSync(unfinished, { recursive: true });
	// Copying the file by hand could miss recent writes, this cannot.
	client.prepare('vacuum into ?').run(join(unfinished, 'pet-health.db'));
	const photos = join(dataDir, 'photos');
	if (existsSync(photos)) cpSync(photos, join(unfinished, 'photos'), { recursive: true });

	rmSync(target, { recursive: true, force: true });
	renameSync(unfinished, target);
	for (const old of listBackups(dataDir).slice(KEPT)) {
		rmSync(join(folder(dataDir), old), { recursive: true });
	}
}

/** The nightly backup is due from 3 in the morning, or later if the server was off. */
export function isBackupDue(dataDir: string, date: string, hour: number) {
	return hour >= 3 && listBackups(dataDir)[0] !== date;
}
