import { eq, inArray } from 'drizzle-orm';
import Papa from 'papaparse';
import { formatWeight } from '#lib/domain/weight.js';
import { m } from '#lib/paraglide/messages.js';
import { getLocale } from '#lib/paraglide/runtime.js';
import type { Db } from '../db/connect.js';
import * as schema from '../db/schema.js';
import { notesOf, recordedDays } from '../services/history.js';
import type { Pet } from '../services/pets.js';
import { doseText, episodeText } from './markdown.js';

const known = ['vomit', 'diarrhea', 'blood_in_urine'];

/** The columns that the import recognises by itself. The template and the export share them. */
const columns = () => [
	m.field_date(),
	m.pee(),
	m.poop(),
	`${m.weight()} (kg)`,
	m.food(),
	m.episode_vomit(),
	m.episode_diarrhea(),
	m.episode_blood_in_urine(),
	m.csv_other_episodes(),
	m.notes()
];

// Excel in Italian expects semicolons, and needs the first character to read accents correctly.
const csv = (rows: (string | number | null)[][]) =>
	'\ufeff' + Papa.unparse(rows, { delimiter: ';', escapeFormulae: true });

export const template = () => csv([columns()]);

/** One row per recorded day, over the whole history. */
export function toCsv(db: Db, pet: Pet): string {
	const rows = recordedDays(db, pet.id, '0000-01-01', '9999-12-31').map((day) => {
		// A day without episodes says nothing about them, unless it was confirmed.
		const count = (type: string) =>
			day.episodes.filter((one) => one.type === type).length || (day.confirmed ? 0 : null);
		return [
			day.date,
			day.pee,
			day.poop,
			day.weight === null ? null : formatWeight(day.weight, getLocale()),
			day.meals
				.map(({ food, offered, eaten }) =>
					[food, eaten ?? offered].filter((x) => x !== null).join(' ')
				)
				.join('; '),
			...known.map(count),
			day.episodes
				.filter(({ type }) => !known.includes(type))
				.map(episodeText)
				.join('; '),
			notesOf(day).join(' / '),
			day.doses.map(doseText).join('; '),
			day.confirmed ? m.yes() : m.no()
		];
	});
	return csv([[...columns(), m.csv_medicines(), m.csv_confirmed()], ...rows]);
}

/** Every record about the cat, as stored. Users, passwords and photos are not part of it. */
export function toJson(db: Db, pet: Pet, version: string): string {
	const of = <
		T extends
			| typeof schema.day
			| typeof schema.meal
			| typeof schema.episode
			| typeof schema.dayNote
			| typeof schema.condition
			| typeof schema.defaultMeal
			| typeof schema.defaultNote
			| typeof schema.defaultEpisode
			| typeof schema.treatment
	>(
		table: T
	) => db.select().from(table).where(eq(table.petId, pet.id)).all();
	const treatments = db
		.select()
		.from(schema.treatment)
		.where(eq(schema.treatment.petId, pet.id))
		.all();
	const ids = treatments.map(({ id }) => id);
	const data = {
		app: 'pet-health-monitor',
		version,
		exportedAt: new Date(),
		units: { weightGrams: 'g', gramsOffered: 'g', gramsEaten: 'g' },
		note: 'null means not recorded, which is not the same as 0',
		pet: { ...pet, photo: undefined },
		conditions: of(schema.condition),
		foods: db.select().from(schema.food).all(),
		medications: db.select().from(schema.medication).all(),
		defaultMeals: of(schema.defaultMeal),
		defaultNotes: of(schema.defaultNote),
		defaultEpisodes: of(schema.defaultEpisode),
		treatments,
		treatmentSchedules: db
			.select()
			.from(schema.treatmentSchedule)
			.where(inArray(schema.treatmentSchedule.treatmentId, ids))
			.all(),
		days: of(schema.day),
		meals: of(schema.meal),
		dayNotes: of(schema.dayNote),
		episodes: of(schema.episode),
		doses: db.select().from(schema.doseLog).where(inArray(schema.doseLog.treatmentId, ids)).all()
	};
	return JSON.stringify(data, null, '\t');
}
