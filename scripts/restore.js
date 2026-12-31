// Puts back the database and the photos of a daily backup. The app must be stopped.
// Usage: node scripts/restore.js <YYYY-MM-DD>
import { cpSync, existsSync, mkdirSync, readdirSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import Database from 'better-sqlite3';

const dataDir = process.env.DATA_DIR ?? './data';
const daily = join(dataDir, 'backups', 'daily');
const live = join(dataDir, 'pet-health.db');
const photos = join(dataDir, 'photos');

function stop(message) {
	console.error(message);
	process.exit(1);
}

const dates = existsSync(daily)
	? readdirSync(daily).filter((name) => /^\d{4}-\d{2}-\d{2}$/.test(name))
	: [];
const date = process.argv[2];
if (!dates.includes(date)) {
	stop(
		`Usage: node scripts/restore.js <YYYY-MM-DD>\nBackups: ${dates.sort().join(', ') || 'none'}`
	);
}

const source = join(daily, date);
const copy = new Database(join(source, 'pet-health.db'), { readonly: true });
if (copy.pragma('quick_check', { simple: true }) !== 'ok') stop('This backup is damaged.');
copy.close();

if (existsSync(live)) {
	const current = new Database(live, { timeout: 1000 });
	try {
		// Works only when nothing else has the database open. It also puts every write in one file.
		current.pragma('journal_mode = DELETE');
	} catch {
		stop('Stop the app first: docker compose stop app');
	}
	current.close();
}

const kept = join(
	dataDir,
	'backups',
	`before-restore-${new Date().toISOString().replace(/[:.]/g, '-')}`
);
mkdirSync(kept, { recursive: true });
if (existsSync(live)) renameSync(live, join(kept, 'pet-health.db'));
if (existsSync(photos)) renameSync(photos, join(kept, 'photos'));
cpSync(join(source, 'pet-health.db'), live);
if (existsSync(join(source, 'photos'))) {
	cpSync(join(source, 'photos'), photos, { recursive: true });
}
console.log(`Restored ${date}. The previous data is kept in ${kept}`);
