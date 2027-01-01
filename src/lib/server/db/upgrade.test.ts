import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { connect } from './connect.js';

type Journal = { entries: { idx: number; tag: string }[] };

/** The migrations of the app as it was before the one with this number. */
function migrationsBefore(dir: string, idx: number) {
	const old = join(dir, 'drizzle');
	mkdirSync(join(old, 'meta'), { recursive: true });
	const journal = JSON.parse(readFileSync('drizzle/meta/_journal.json', 'utf8')) as Journal;
	journal.entries = journal.entries.filter((entry) => entry.idx < idx);
	writeFileSync(join(old, 'meta', '_journal.json'), JSON.stringify(journal));
	for (const { tag } of journal.entries)
		copyFileSync(`drizzle/${tag}.sql`, join(old, `${tag}.sql`));
	return old;
}

it('keeps recorded doses when a migration rebuilds the table they refer to', () => {
	const dir = mkdtempSync(join(tmpdir(), 'pet-health-'));
	const old = migrationsBefore(dir, 2);
	const data = join(dir, 'data');
	const before = connect(data, old).client;
	before.exec(`
		insert into pet (id, name) values ('p', 'Micia');
		insert into medication (id, name, unit) values ('m', 'Drops', 'ml');
		insert into treatment (id, pet_id, medication_id, dose, times, start_date)
			values ('t', 'p', 'm', 1, '["08:00"]', '2027-01-01');
		insert into dose_log (id, treatment_id, date, slot, status)
			values ('d', 't', '2027-01-01', '08:00', 'taken');
	`);
	before.close();

	const after = connect(data).client;
	expect(after.prepare('select count(*) from dose_log').pluck().get()).toBe(1);
	expect(after.pragma('foreign_key_check')).toEqual([]);
	expect(after.pragma('foreign_keys', { simple: true })).toBe(1);
	after.close();
	rmSync(dir, { recursive: true });
});

it('keeps how every treatment behaves when "only when needed" gets its own column', () => {
	const dir = mkdtempSync(join(tmpdir(), 'pet-health-'));
	const data = join(dir, 'data');
	const before = connect(data, migrationsBefore(dir, 5)).client;
	before.exec(`
		insert into pet (id, name) values ('p', 'Micia');
		insert into medication (id, name, unit) values ('m', 'Drops', 'ml');
		insert into treatment (id, pet_id, medication_id, starts_on, start_date, end_date) values
			('on', 'p', 'm', true, '2027-01-01', null),
			('off', 'p', 'm', false, '2027-01-01', null),
			('off until', 'p', 'm', false, '2027-01-01', '2027-01-10');
	`);
	const rows = before.prepare('select * from treatment order by id').all() as { id: string }[];
	before.close();

	const after = connect(data).client;
	expect(after.prepare('select * from treatment order by id').all()).toEqual(
		rows.map((row) => ({ ...row, as_needed: row.id === 'off' ? 1 : 0 }))
	);
	after.close();
	rmSync(dir, { recursive: true });
});
