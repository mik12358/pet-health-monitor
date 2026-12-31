import { sql } from 'drizzle-orm';
import {
	check,
	index,
	integer,
	primaryKey,
	real,
	sqliteTable,
	text,
	uniqueIndex
} from 'drizzle-orm/sqlite-core';

// Days are local calendar dates stored as YYYY-MM-DD. Instants are stored as epoch milliseconds.
// A missing value means "not recorded" and is never the same as zero.

const id = () =>
	text('id')
		.primaryKey()
		.$defaultFn(() => crypto.randomUUID());
const createdAt = () =>
	integer('created_at', { mode: 'timestamp_ms' })
		.notNull()
		.default(sql`(unixepoch() * 1000)`);
const startsOn = () => integer('starts_on', { mode: 'boolean' }).notNull().default(true);
const petRef = () =>
	text('pet_id')
		.notNull()
		.references(() => pet.id, { onDelete: 'cascade' });

export const pet = sqliteTable('pet', {
	id: id(),
	name: text('name').notNull(),
	birthDate: text('birth_date'),
	birthDateEstimated: integer('birth_date_estimated', { mode: 'boolean' }).notNull().default(false),
	breed: text('breed'),
	sex: text('sex', { enum: ['female', 'male'] }),
	neutered: integer('neutered', { mode: 'boolean' }),
	photo: text('photo'),
	notes: text('notes'),
	createdAt: createdAt()
});

export const condition = sqliteTable('condition', {
	id: id(),
	petId: petRef(),
	name: text('name').notNull(),
	diagnosedOn: text('diagnosed_on'),
	status: text('status', { enum: ['active', 'remission', 'resolved'] })
		.notNull()
		.default('active'),
	notes: text('notes')
});

export const importBatch = sqliteTable('import_batch', {
	id: id(),
	petId: petRef(),
	fileName: text('file_name').notNull(),
	rowCount: integer('row_count').notNull(),
	createdAt: createdAt(),
	revertedAt: integer('reverted_at', { mode: 'timestamp_ms' })
});

export const day = sqliteTable(
	'day',
	{
		petId: petRef(),
		date: text('date').notNull(),
		peeCount: integer('pee_count'),
		poopCount: integer('poop_count'),
		weightGrams: integer('weight_grams'),
		notes: text('notes'),
		confirmedAt: integer('confirmed_at', { mode: 'timestamp_ms' }),
		importBatchId: text('import_batch_id').references(() => importBatch.id, {
			onDelete: 'set null'
		})
	},
	(t) => [
		primaryKey({ columns: [t.petId, t.date] }),
		check('day_pee_not_negative', sql`${t.peeCount} >= 0`),
		check('day_poop_not_negative', sql`${t.poopCount} >= 0`),
		check('day_weight_positive', sql`${t.weightGrams} > 0`)
	]
);

export const food = sqliteTable('food', {
	id: id(),
	name: text('name').notNull(),
	brand: text('brand'),
	kind: text('kind', { enum: ['wet', 'dry', 'treat', 'other'] })
		.notNull()
		.default('wet'),
	kcalPer100g: real('kcal_per_100g'),
	archived: integer('archived', { mode: 'boolean' }).notNull().default(false)
});

// startsOn: whether the item is already selected when "Today" opens.
// validFrom and validTo keep past days unchanged when a default is edited.
export const defaultMeal = sqliteTable('default_meal', {
	id: id(),
	petId: petRef(),
	foodId: text('food_id')
		.notNull()
		.references(() => food.id),
	grams: real('grams').notNull(),
	moment: text('moment'),
	startsOn: startsOn(),
	validFrom: text('valid_from').notNull(),
	validTo: text('valid_to')
});

export const defaultNote = sqliteTable('default_note', {
	id: id(),
	petId: petRef(),
	text: text('text').notNull(),
	startsOn: startsOn(),
	validFrom: text('valid_from').notNull(),
	validTo: text('valid_to')
});

export const meal = sqliteTable(
	'meal',
	{
		id: id(),
		petId: petRef(),
		date: text('date').notNull(),
		foodId: text('food_id')
			.notNull()
			.references(() => food.id),
		gramsOffered: real('grams_offered'),
		gramsEaten: real('grams_eaten'),
		moment: text('moment')
	},
	(t) => [index('meal_pet_date').on(t.petId, t.date)]
);

export const medication = sqliteTable('medication', {
	id: id(),
	name: text('name').notNull(),
	kind: text('kind', { enum: ['medicine', 'supplement'] })
		.notNull()
		.default('medicine'),
	unit: text('unit').notNull()
});

export const treatment = sqliteTable(
	'treatment',
	{
		id: id(),
		petId: petRef(),
		medicationId: text('medication_id')
			.notNull()
			.references(() => medication.id),
		dose: real('dose').notNull(),
		times: text('times', { mode: 'json' }).$type<string[]>().notNull(),
		everyDays: integer('every_days').notNull().default(1),
		startsOn: startsOn(),
		startDate: text('start_date').notNull(),
		endDate: text('end_date'), // the last day, included. Empty for a long-term treatment.
		notes: text('notes')
	},
	(t) => [
		check('treatment_every_days_positive', sql`${t.everyDays} > 0`),
		check('treatment_dates_in_order', sql`${t.endDate} is null or ${t.endDate} >= ${t.startDate}`)
	]
);

export const doseLog = sqliteTable(
	'dose_log',
	{
		id: id(),
		treatmentId: text('treatment_id')
			.notNull()
			.references(() => treatment.id, { onDelete: 'cascade' }),
		date: text('date').notNull(),
		slot: text('slot').notNull(),
		status: text('status', { enum: ['taken', 'skipped'] }).notNull(),
		givenAt: integer('given_at', { mode: 'timestamp_ms' })
	},
	(t) => [uniqueIndex('dose_once_per_slot').on(t.treatmentId, t.date, t.slot)]
);

export const episode = sqliteTable(
	'episode',
	{
		id: id(),
		petId: petRef(),
		date: text('date').notNull(),
		time: text('time'),
		type: text('type').notNull(),
		severity: text('severity', { enum: ['mild', 'moderate', 'severe'] }),
		notes: text('notes')
	},
	(t) => [index('episode_pet_date').on(t.petId, t.date)]
);
