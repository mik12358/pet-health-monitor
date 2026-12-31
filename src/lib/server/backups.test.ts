import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { addDays } from '#lib/domain/dates.js';
import { createBackup, isBackupDue, listBackups } from './backups.js';
import { connect } from './db/connect.js';
import { currentPet, savePet } from './services/pets.js';

let dir: string;
let connection: ReturnType<typeof connect>;

beforeEach(() => {
	dir = mkdtempSync(join(tmpdir(), 'pet-health-'));
	connection = connect(dir);
});
afterEach(() => {
	connection.client.close();
	rmSync(dir, { recursive: true, force: true });
});

const restore = (date: string) =>
	execFileSync('node', ['scripts/restore.js', date], {
		env: { ...process.env, DATA_DIR: dir },
		stdio: 'pipe'
	}).toString();

it('keeps the last 30 days and replaces a backup of the same day', () => {
	for (let i = 0; i < 32; i++) createBackup(connection.client, dir, addDays('2027-01-01', i));
	createBackup(connection.client, dir, '2027-02-01');
	const dates = listBackups(dir);
	expect(dates).toHaveLength(30);
	expect(dates[0]).toBe('2027-02-01');
	expect(dates.at(-1)).toBe('2027-01-03');
});

it('is due once a day from 3 in the morning', () => {
	expect(isBackupDue(dir, '2027-01-01', 2)).toBe(false);
	expect(isBackupDue(dir, '2027-01-01', 3)).toBe(true);
	createBackup(connection.client, dir, '2027-01-01');
	expect(isBackupDue(dir, '2027-01-01', 15)).toBe(false);
	expect(isBackupDue(dir, '2027-01-02', 15)).toBe(true);
});

it('restores the data and the photos of a day, and keeps what was there', () => {
	savePet(connection.db, { name: 'Before' });
	mkdirSync(join(dir, 'photos'), { recursive: true });
	writeFileSync(join(dir, 'photos', 'a.jpg'), 'a');
	createBackup(connection.client, dir, '2027-01-01');
	savePet(connection.db, { name: 'After' });
	writeFileSync(join(dir, 'photos', 'b.jpg'), 'b');

	expect(() => restore('2027-01-01')).toThrow(/Stop the app/);
	expect(currentPet(connection.db)?.name).toBe('After');

	connection.client.close();
	expect(() => restore('2027-01-09')).toThrow(/2027-01-01/);
	const kept = restore('2027-01-01').match(/kept in (.*)/)![1];

	connection = connect(dir);
	expect(currentPet(connection.db)?.name).toBe('Before');
	expect(existsSync(join(dir, 'photos', 'a.jpg'))).toBe(true);
	expect(existsSync(join(dir, 'photos', 'b.jpg'))).toBe(false);
	expect(existsSync(join(kept, 'photos', 'b.jpg'))).toBe(true);
	const old = connect(kept);
	expect(currentPet(old.db)?.name).toBe('After');
	old.client.close();
});
