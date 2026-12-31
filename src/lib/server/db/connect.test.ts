import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { backup, connect } from './connect.js';
import { day, pet } from './schema.js';

let dir: string;
beforeEach(() => {
	dir = mkdtempSync(join(tmpdir(), 'pet-health-'));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

function addPet(db: ReturnType<typeof connect>['db']) {
	return db.insert(pet).values({ name: 'Micia' }).returning().get();
}

describe('connect', () => {
	it('keeps the data when the app restarts, without a needless backup', () => {
		const first = connect(dir);
		addPet(first.db);
		first.client.close();

		const second = connect(dir);
		expect(second.db.select().from(pet).all()).toHaveLength(1);
		expect(readdirSync(dir)).not.toContain('backups');
		second.client.close();
	});

	it('backs up an existing database before it applies migrations', () => {
		const old = new Database(join(dir, 'pet-health.db'));
		old.exec("create table legacy (name text); insert into legacy values ('kept')");
		old.close();

		connect(dir).client.close();

		const [copy] = readdirSync(join(dir, 'backups'));
		const saved = new Database(join(dir, 'backups', copy), { readonly: true });
		expect(saved.prepare('select name from legacy').get()).toEqual({ name: 'kept' });
		saved.close();
	});

	it('includes writes that are still in the write-ahead log in a backup', () => {
		const { client, db } = connect(dir);
		addPet(db);
		const copy = new Database(backup(client, join(dir, 'backups'), 'test'), { readonly: true });
		expect(copy.prepare('select name from pet').all()).toEqual([{ name: 'Micia' }]);
		copy.close();
		client.close();
	});
});

describe('day', () => {
	it('tells zero apart from not recorded', () => {
		const { client, db } = connect(dir);
		const { id: petId } = addPet(db);
		db.insert(day)
			.values([
				{ petId, date: '2027-01-01', peeCount: 0 },
				{ petId, date: '2027-01-02' }
			])
			.run();
		expect(
			db
				.select()
				.from(day)
				.all()
				.map((d) => d.peeCount)
		).toEqual([0, null]);
		client.close();
	});

	it('refuses negative counts and a second row for the same day', () => {
		const { client, db } = connect(dir);
		const { id: petId } = addPet(db);
		const insert = (peeCount: number) =>
			db.insert(day).values({ petId, date: '2027-01-01', peeCount }).run();
		expect(() => insert(-1)).toThrow();
		insert(1);
		expect(() => insert(2)).toThrow();
		client.close();
	});
});
