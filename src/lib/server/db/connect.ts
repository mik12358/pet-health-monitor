import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import * as schema from './schema.js';

export type Db = ReturnType<typeof connect>['db'];

type Journal = { entries: { when: number }[] };

/** Opens the database in `dataDir`, creating it if needed, and applies pending migrations. */
export function connect(dataDir: string, migrationsFolder = 'drizzle') {
	mkdirSync(dataDir, { recursive: true });
	const file = join(dataDir, 'pet-health.db');
	const existed = existsSync(file);

	const client = new Database(file);
	client.pragma('journal_mode = WAL');
	client.pragma('busy_timeout = 5000');

	if (existed && hasPendingMigrations(client, migrationsFolder)) {
		backup(client, join(dataDir, 'backups'), 'pre-migration');
	}

	const db = drizzle(client, { schema });
	// A migration that rebuilds a table drops the old one, which would delete the rows that refer to
	// it. The switch inside the migration has no effect in a transaction, so it is set here.
	client.pragma('foreign_keys = OFF');
	migrate(db, { migrationsFolder });
	client.pragma('foreign_keys = ON');
	return { client, db };
}

function hasPendingMigrations(client: Database.Database, migrationsFolder: string) {
	const journal = JSON.parse(
		readFileSync(join(migrationsFolder, 'meta', '_journal.json'), 'utf8')
	) as Journal;
	const tracked = client
		.prepare("select 1 from sqlite_master where type = 'table' and name = '__drizzle_migrations'")
		.get();
	if (!tracked) return true;
	const { last } = client
		.prepare('select max(created_at) as last from __drizzle_migrations')
		.get() as { last: number | null };
	return journal.entries.some((entry) => entry.when > Number(last ?? 0));
}

/** Writes a consistent copy of a live database. Copying the file by hand could miss recent writes. */
export function backup(client: Database.Database, folder: string, label: string) {
	mkdirSync(folder, { recursive: true });
	const stamp = new Date().toISOString().replace(/[:.]/g, '-');
	const target = join(folder, `${label}-${stamp}.db`);
	client.prepare('vacuum into ?').run(target);
	return target;
}
