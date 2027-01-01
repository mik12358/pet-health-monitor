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
	revertedAt: integer('reverted_at', { mode: 'timestamp_ms' }),
	// The field chosen for each column title, proposed again for the next file.
	mapping: text('mapping', { mode: 'json' }).$type<Record<string, string>>(),
	// What the import changed, day by day, so that it can be undone.
	changes: text('changes', { mode: 'json' }).$type<unknown>()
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
		// Set with the first change to a day. When the day is over, its defaults are then saved too.
		touchedAt: integer('touched_at', { mode: 'timestamp_ms' }),
		// Set once the day is complete: its defaults are saved, and no longer proposed.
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

/** Episodes offered in "Today" with one tap. Recorded ones copy the type, so these can go away. */
export const defaultEpisode = sqliteTable('default_episode', {
	id: id(),
	petId: petRef(),
	type: text('type').notNull() // a known type, or the words of a person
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
		moment: text('moment'),
		defaultMealId: text('default_meal_id').references(() => defaultMeal.id),
		// False records that a default meal was explicitly not given that day.
		given: integer('given', { mode: 'boolean' }).notNull().default(true)
	},
	(t) => [
		index('meal_pet_date').on(t.petId, t.date),
		uniqueIndex('meal_once_per_default').on(t.petId, t.date, t.defaultMealId)
	]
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
		startsOn: startsOn(),
		// Given only when needed: no dose is expected, so none is ever missing.
		asNeeded: integer('as_needed', { mode: 'boolean' }).notNull().default(false),
		startDate: text('start_date').notNull(),
		endDate: text('end_date'), // the last day, included. Empty for a long-term treatment.
		notes: text('notes')
	},
	(t) => [
		check('treatment_dates_in_order', sql`${t.endDate} is null or ${t.endDate} >= ${t.startDate}`)
	]
);

// Editing the dose or the times adds a row, so that past days keep what was prescribed then.
export const treatmentSchedule = sqliteTable(
	'treatment_schedule',
	{
		treatmentId: text('treatment_id')
			.notNull()
			.references(() => treatment.id, { onDelete: 'cascade' }),
		validFrom: text('valid_from').notNull(),
		dose: real('dose').notNull(),
		times: text('times', { mode: 'json' }).$type<string[]>().notNull(),
		everyDays: integer('every_days').notNull().default(1)
	},
	(t) => [
		primaryKey({ columns: [t.treatmentId, t.validFrom] }),
		check('schedule_every_days_positive', sql`${t.everyDays} > 0`)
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
		slot: text('slot').notNull(), // the planned time, as HH:MM
		dose: real('dose'), // copied from the schedule when it was recorded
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

// The text is copied, so that editing a default note leaves past days as they were.
export const dayNote = sqliteTable(
	'day_note',
	{
		petId: petRef(),
		date: text('date').notNull(),
		defaultNoteId: text('default_note_id')
			.notNull()
			.references(() => defaultNote.id),
		text: text('text').notNull(),
		present: integer('present', { mode: 'boolean' }).notNull()
	},
	(t) => [primaryKey({ columns: [t.petId, t.date, t.defaultNoteId] })]
);

/** Operations already applied to a counter, so that a retry after a network error counts once. */
export const counterOperation = sqliteTable('counter_operation', {
	id: text('id').primaryKey(),
	createdAt: createdAt()
});

// The tables below follow the names and fields that Better Auth expects.
const instant = (name: string) => integer(name, { mode: 'timestamp_ms' });

export const user = sqliteTable('user', {
	id: text('id').primaryKey(),
	name: text('name').notNull(),
	email: text('email').notNull().unique(),
	emailVerified: integer('email_verified', { mode: 'boolean' }).notNull().default(false),
	image: text('image'),
	username: text('username').unique(),
	displayUsername: text('display_username'),
	createdAt: createdAt(),
	updatedAt: instant('updated_at').notNull()
});

export const session = sqliteTable(
	'session',
	{
		id: text('id').primaryKey(),
		token: text('token').notNull().unique(),
		userId: text('user_id')
			.notNull()
			.references(() => user.id, { onDelete: 'cascade' }),
		expiresAt: instant('expires_at').notNull(),
		ipAddress: text('ip_address'),
		userAgent: text('user_agent'),
		createdAt: createdAt(),
		updatedAt: instant('updated_at').notNull()
	},
	(t) => [index('session_user').on(t.userId)]
);

export const account = sqliteTable(
	'account',
	{
		id: text('id').primaryKey(),
		accountId: text('account_id').notNull(),
		providerId: text('provider_id').notNull(),
		userId: text('user_id')
			.notNull()
			.references(() => user.id, { onDelete: 'cascade' }),
		accessToken: text('access_token'),
		refreshToken: text('refresh_token'),
		idToken: text('id_token'),
		accessTokenExpiresAt: instant('access_token_expires_at'),
		refreshTokenExpiresAt: instant('refresh_token_expires_at'),
		scope: text('scope'),
		password: text('password'),
		createdAt: createdAt(),
		updatedAt: instant('updated_at').notNull()
	},
	(t) => [index('account_user').on(t.userId)]
);

export const verification = sqliteTable('verification', {
	id: text('id').primaryKey(),
	identifier: text('identifier').notNull(),
	value: text('value').notNull(),
	expiresAt: instant('expires_at').notNull(),
	createdAt: createdAt(),
	updatedAt: instant('updated_at').notNull()
});
