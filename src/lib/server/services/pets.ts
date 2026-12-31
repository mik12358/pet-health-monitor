import { and, asc, eq } from 'drizzle-orm';
import { redirect } from '@sveltejs/kit';
import { resolve } from '$app/paths';
import type { Db } from '../db/connect.js';
import { openDatabase } from '../db/index.js';
import { condition, pet } from '../db/schema.js';

export type Pet = typeof pet.$inferSelect;
export type PetFields = Omit<typeof pet.$inferInsert, 'id' | 'createdAt' | 'photo'>;
export type ConditionFields = Omit<typeof condition.$inferInsert, 'id' | 'petId'>;

// The data model allows several pets. The interface follows one, the first.
export function currentPet(db: Db): Pet | undefined {
	return db.select().from(pet).orderBy(asc(pet.createdAt), asc(pet.id)).limit(1).get();
}

/** The current pet, or a redirect to the page that creates it. */
export function requirePet() {
	const { db } = openDatabase();
	const found = currentPet(db);
	if (!found) redirect(303, resolve('/settings/profile'));
	return { db, pet: found };
}

export function savePet(db: Db, fields: PetFields): Pet {
	const existing = currentPet(db);
	return existing
		? db.update(pet).set(fields).where(eq(pet.id, existing.id)).returning().get()
		: db.insert(pet).values(fields).returning().get();
}

export function setPhoto(db: Db, petId: string, photo: string | null) {
	db.update(pet).set({ photo }).where(eq(pet.id, petId)).run();
}

export function listConditions(db: Db, petId: string) {
	return db
		.select()
		.from(condition)
		.where(eq(condition.petId, petId))
		.orderBy(asc(condition.status), asc(condition.name))
		.all();
}

export function saveCondition(db: Db, petId: string, id: string | null, fields: ConditionFields) {
	if (!id)
		return db
			.insert(condition)
			.values({ petId, ...fields })
			.run();
	return db
		.update(condition)
		.set(fields)
		.where(and(eq(condition.id, id), eq(condition.petId, petId)))
		.run();
}

export function removeCondition(db: Db, petId: string, id: string) {
	db.delete(condition)
		.where(and(eq(condition.id, id), eq(condition.petId, petId)))
		.run();
}
