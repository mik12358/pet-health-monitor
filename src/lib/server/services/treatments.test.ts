import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { connect, type Db } from '../db/connect.js';
import * as days from './days.js';
import { savePet } from './pets.js';
import * as service from './treatments.js';

const TODAY = '2027-01-13';
const base: service.TreatmentFields = {
	name: 'Antibiotic',
	kind: 'medicine',
	unit: 'ml',
	dose: 0.5,
	times: ['08:00', '20:00'],
	everyDays: 1,
	startDate: '2027-01-10',
	endDate: '2027-01-19',
	notes: null
};

let dir: string;
let connection: ReturnType<typeof connect>;
let db: Db;
let petId: string;
let id: string;

const add = (fields: Partial<service.TreatmentFields> = {}) =>
	service.saveTreatment(db, petId, null, { ...base, ...fields }, TODAY)!;
const doses = (date: string) =>
	days.getDay(db, petId, date).doses.map((d) => `${d.slot} ${d.name} ${d.dose} ${d.state}`);
const summary = () => service.overview(db, petId, TODAY).find((t) => t.id === id)!;

beforeEach(() => {
	dir = mkdtempSync(join(tmpdir(), 'pet-health-'));
	connection = connect(dir);
	db = connection.db;
	petId = savePet(db, { name: 'Micia' }).id;
	id = add();
});
afterEach(() => {
	connection.client.close();
	rmSync(dir, { recursive: true, force: true });
});

it('suggests the doses inside the cycle and records them when the day is confirmed', () => {
	expect(doses('2027-01-09')).toEqual([]);
	expect(doses('2027-01-20')).toEqual([]);
	expect(doses(TODAY)).toEqual([
		'08:00 Antibiotic 0.5 suggested',
		'20:00 Antibiotic 0.5 suggested'
	]);

	service.setDose(db, petId, TODAY, id, '20:00', false);
	days.confirmDay(db, petId, TODAY);
	expect(doses(TODAY)).toEqual(['08:00 Antibiotic 0.5 recorded', '20:00 Antibiotic 0.5 skipped']);
});

const edit = (fields: Partial<service.TreatmentFields>) =>
	service.saveTreatment(db, petId, id, { ...base, ...fields }, TODAY);

it('does not suggest a treatment to confirm, and keeps that choice when a form lacks it', () => {
	edit({ inToday: 'to_confirm' });
	edit({ notes: 'After the meal' });
	expect(summary().inToday).toBe('to_confirm');
	days.confirmDay(db, petId, TODAY);
	expect(doses(TODAY)).toEqual(['08:00 Antibiotic 0.5 off', '20:00 Antibiotic 0.5 off']);
});

it('counts taken, skipped and missing doses, without today', () => {
	service.setDose(db, petId, '2027-01-10', id, '08:00', true);
	service.setDose(db, petId, '2027-01-10', id, '20:00', false);
	expect(summary()).toMatchObject({ taken: 1, skipped: 1, missing: 4 });
});

it('expects nothing from one given only when needed, and lets a dose be undone', () => {
	id = add({ name: 'Paste', endDate: null, times: ['12:00'], inToday: 'as_needed' });
	service.setDose(db, petId, '2027-01-11', id, '12:00', true);
	expect(summary()).toMatchObject({ taken: 1, missing: 0 });
	service.setDose(db, petId, '2027-01-11', id, '12:00', false);
	expect(summary()).toMatchObject({ taken: 0, skipped: 0 });
});

it('reports a forgotten dose of a long-term treatment to confirm', () => {
	id = add({ name: 'Drops', endDate: null, times: ['12:00'], inToday: 'to_confirm' });
	service.setDose(db, petId, '2027-01-11', id, '12:00', true);
	expect(summary()).toMatchObject({ taken: 1, missing: 2 });
});

describe('editing', () => {
	it('keeps past days as they were prescribed', () => {
		service.setDose(db, petId, '2027-01-12', id, '08:00', true);
		service.setDose(db, petId, TODAY, id, '08:00', true);
		service.saveTreatment(db, petId, id, { ...base, dose: 1, times: ['09:00'] }, TODAY);
		expect(doses('2027-01-12')).toEqual([
			'08:00 Antibiotic 0.5 recorded',
			'20:00 Antibiotic 0.5 suggested'
		]);
		expect(doses(TODAY)).toEqual(['08:00 Antibiotic 0.5 recorded', '09:00 Antibiotic 1 suggested']);
	});

	it('moves a dose given today to the new time, instead of suggesting it again', () => {
		service.setDose(db, petId, '2027-01-12', id, '08:00', true);
		service.setDose(db, petId, TODAY, id, '08:00', true);
		service.saveTreatment(db, petId, id, { ...base, times: ['09:00', '20:00'] }, TODAY);
		expect(doses('2027-01-12')[0]).toBe('08:00 Antibiotic 0.5 recorded');
		expect(doses(TODAY)).toEqual([
			'09:00 Antibiotic 0.5 recorded',
			'20:00 Antibiotic 0.5 suggested'
		]);
	});

	it('corrects the whole plan while nothing is recorded', () => {
		service.saveTreatment(db, petId, id, { ...base, dose: 1 }, TODAY);
		expect(doses('2027-01-10')[0]).toBe('08:00 Antibiotic 1 suggested');
	});

	it('extends the last day and removes only what has no history', () => {
		service.extendTreatment(db, petId, id, 1);
		expect(summary().progress).toMatchObject({ day: 4, total: 11, left: 7 });
		service.setDose(db, petId, TODAY, id, '08:00', true);
		service.removeTreatment(db, petId, id);
		expect(service.overview(db, petId, TODAY)).toHaveLength(1);
		service.removeTreatment(db, petId, add({ name: 'Mistake' }));
		expect(service.overview(db, petId, TODAY)).toHaveLength(1);
	});
});
