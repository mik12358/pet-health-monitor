import { and, asc, between, eq, gte, inArray, isNull, or } from 'drizzle-orm';
import { daysBetween, plannedTimes, progress, scheduleOn } from '#lib/domain/cycle.js';
import { addDays, type LocalDate } from '#lib/domain/dates.js';
import type { TodayMode } from '#lib/domain/options.js';
import type { Db } from '../db/connect.js';
import { doseLog, medication, treatment, treatmentSchedule } from '../db/schema.js';

export type MedicationKind = typeof medication.$inferSelect.kind;
export type TreatmentFields = {
	name: string;
	kind: MedicationKind;
	unit: string;
	dose: number;
	times: string[];
	everyDays: number;
	startDate: LocalDate;
	endDate: LocalDate | null;
	notes: string | null;
	/** Left out, a treatment keeps what it has, and a new one is selected. */
	inToday?: TodayMode;
};

export function listMedications(db: Db) {
	return db.select().from(medication).orderBy(asc(medication.name)).all();
}

function groupByTreatment<T extends { treatmentId: string }>(rows: T[]) {
	const groups = new Map<string, T[]>();
	for (const row of rows) {
		const group = groups.get(row.treatmentId);
		if (group) group.push(row);
		else groups.set(row.treatmentId, [row]);
	}
	return groups;
}

/**
 * Every treatment with its schedules, oldest first, and its recorded doses: all of them, or only
 * those of a period, which is much less to read.
 */
export function treatments(db: Db, petId: string, period?: { start: LocalDate; end: LocalDate }) {
	const rows = db
		.select({
			id: treatment.id,
			name: medication.name,
			kind: medication.kind,
			unit: medication.unit,
			startsOn: treatment.startsOn,
			asNeeded: treatment.asNeeded,
			startDate: treatment.startDate,
			endDate: treatment.endDate,
			notes: treatment.notes
		})
		.from(treatment)
		.innerJoin(medication, eq(medication.id, treatment.medicationId))
		.where(eq(treatment.petId, petId))
		.orderBy(asc(medication.name), asc(treatment.startDate), asc(treatment.id))
		.all();
	const ids = rows.map((row) => row.id);
	const schedules = db
		.select()
		.from(treatmentSchedule)
		.where(inArray(treatmentSchedule.treatmentId, ids))
		.orderBy(asc(treatmentSchedule.validFrom))
		.all();
	const doses = db
		.select()
		.from(doseLog)
		.where(
			and(
				inArray(doseLog.treatmentId, ids),
				period && between(doseLog.date, period.start, period.end)
			)
		)
		.all();
	const schedulesOf = groupByTreatment(schedules);
	const dosesOf = groupByTreatment(doses);
	return rows.map((row) => ({
		...row,
		schedules: schedulesOf.get(row.id) ?? [],
		doses: dosesOf.get(row.id) ?? []
	}));
}

type Treatment = ReturnType<typeof treatments>[number];

const todayMode = (t: Pick<Treatment, 'startsOn' | 'asNeeded'>): TodayMode =>
	t.asNeeded ? 'as_needed' : t.startsOn ? 'selected' : 'to_confirm';

/** The doses from `start` to `end`: given, skipped, and planned but not recorded before `today`. */
export function countDoses(t: Treatment, start: LocalDate, end: LocalDate, today: LocalDate) {
	const doses = t.doses.filter(({ date }) => date >= start && date <= end);
	const taken = doses.filter((d) => d.status === 'taken').length;
	const recorded = new Set(doses.map((d) => `${d.date} ${d.slot}`));
	// Today is not over, so its doses are not missing yet.
	const limits = [end, addDays(today, -1), t.endDate ?? end].sort();
	const first = start > t.startDate ? start : t.startDate;
	let missing = 0;
	for (let i = 0; i <= daysBetween(first, limits[0]) && !t.asNeeded; i++) {
		const date = addDays(first, i);
		missing += plannedTimes(t, scheduleOn(t.schedules, date), date).filter(
			(slot) => !recorded.has(`${date} ${slot}`)
		).length;
	}
	return { taken, skipped: doses.length - taken, missing };
}

/** The treatments with their progress and a summary of the doses, for the page that manages them. */
export function overview(db: Db, petId: string, today: LocalDate) {
	return treatments(db, petId).map(({ schedules, doses, ...t }) => {
		const { dose, times, everyDays } = schedules[schedules.length - 1];
		return {
			...t,
			inToday: todayMode(t),
			dose,
			times,
			everyDays,
			progress: progress(t, today),
			...countDoses({ ...t, schedules, doses }, t.startDate, today, today)
		};
	});
}

export type DoseState = 'recorded' | 'suggested' | 'skipped' | 'off';

/** The doses of one day: those planned, and any recorded that the plan no longer has. */
export function dosesOn(db: Db, petId: string, date: LocalDate, confirmed: boolean) {
	return treatments(db, petId, { start: date, end: date })
		.flatMap((t) => {
			const schedule = scheduleOn(t.schedules, date);
			const logged = t.doses;
			const slots = new Set([...plannedTimes(t, schedule, date), ...logged.map((d) => d.slot)]);
			return [...slots].map((slot) => {
				const saved = logged.find((d) => d.slot === slot);
				const state: DoseState = saved
					? saved.status === 'taken'
						? 'recorded'
						: 'skipped'
					: t.startsOn && !confirmed
						? 'suggested'
						: 'off';
				return {
					treatmentId: t.id,
					slot,
					name: t.name,
					unit: t.unit,
					dose: saved?.dose ?? schedule.dose,
					progress: progress(t, date),
					whenNeeded: t.asNeeded,
					state
				};
			});
		})
		.sort((a, b) => a.slot.localeCompare(b.slot) || a.name.localeCompare(b.name));
}

/** Records a dose as given or skipped. One that is given only when needed goes back to nothing. */
export function setDose(
	db: Db,
	petId: string,
	date: LocalDate,
	treatmentId: string,
	slot: string,
	taken: boolean
) {
	const known = dosesOn(db, petId, date, false).find(
		(d) => d.treatmentId === treatmentId && d.slot === slot
	);
	const source = db.select().from(treatment).where(eq(treatment.id, treatmentId)).get();
	if (!known || !source) return false;
	if (!taken && source.asNeeded) {
		db.delete(doseLog)
			.where(
				and(eq(doseLog.treatmentId, treatmentId), eq(doseLog.date, date), eq(doseLog.slot, slot))
			)
			.run();
		return true;
	}
	const status = taken ? 'taken' : 'skipped';
	db.insert(doseLog)
		.values({ treatmentId, date, slot, dose: known.dose, status })
		.onConflictDoUpdate({
			target: [doseLog.treatmentId, doseLog.date, doseLog.slot],
			set: { status }
		})
		.run();
	return true;
}

/** Finds a medicine by name and unit, whatever the capitals, or adds it. */
export function findOrAddMedication(
	db: Db,
	fields: Pick<TreatmentFields, 'name' | 'kind' | 'unit'>
) {
	const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
	const known = listMedications(db).find(
		(m) => same(m.name, fields.name) && same(m.unit, fields.unit)
	);
	if (!known) return db.insert(medication).values(fields).returning().get();
	if (known.kind !== fields.kind) {
		db.update(medication).set({ kind: fields.kind }).where(eq(medication.id, known.id)).run();
	}
	return known;
}

/**
 * Adds what an imported diary did not say. It was unknown before too, so it applies to the doses
 * already recorded. When there are several times, those doses go to the first.
 */
function completePlan(
	db: Db,
	treatmentId: string,
	old: { validFrom: LocalDate; dose: number; times: string[] },
	plan: { dose: number; times: string[]; everyDays: number }
) {
	db.update(treatmentSchedule)
		.set(plan)
		.where(
			and(
				eq(treatmentSchedule.treatmentId, treatmentId),
				eq(treatmentSchedule.validFrom, old.validFrom)
			)
		)
		.run();
	const mine = eq(doseLog.treatmentId, treatmentId);
	if (plan.dose && !old.dose) {
		db.update(doseLog)
			.set({ dose: plan.dose })
			.where(and(mine, or(isNull(doseLog.dose), eq(doseLog.dose, 0))))
			.run();
	}
	if (!plan.times[0] || old.times[0]) return;
	const doses = db.select().from(doseLog).where(mine).all();
	for (const { id, date } of doses.filter((dose) => !dose.slot)) {
		if (doses.some((dose) => dose.date === date && dose.slot === plan.times[0])) continue;
		db.update(doseLog).set({ slot: plan.times[0] }).where(eq(doseLog.id, id)).run();
	}
}

/**
 * Doses recorded from `today` on follow a new time, as meals do. Otherwise the new time would be
 * suggested too, and count as a second dose when the day ends. With more or fewer times than before
 * nobody can tell which is which, so the doses stay where they are.
 */
function moveDoses(db: Db, treatmentId: string, from: string[], to: string[], today: LocalDate) {
	if (from.length !== to.length) return;
	const mine = and(eq(doseLog.treatmentId, treatmentId), gte(doseLog.date, today));
	const doses = db.select().from(doseLog).where(mine).all();
	const moved = doses.flatMap((dose) => {
		const slot = to[from.indexOf(dose.slot)];
		return slot && slot !== dose.slot ? [{ ...dose, slot }] : [];
	});
	// All out before any goes back, because two times can swap places.
	for (const { id } of moved) db.delete(doseLog).where(eq(doseLog.id, id)).run();
	for (const dose of moved) db.insert(doseLog).values(dose).onConflictDoNothing().run();
}

export function saveTreatment(
	db: Db,
	petId: string,
	id: string | null,
	fields: TreatmentFields,
	today: LocalDate
) {
	return db.transaction((tx) => {
		const inside = tx as unknown as Db;
		const { name, kind, unit, dose, times, everyDays, startDate, endDate, notes, inToday } = fields;
		const medicationId = findOrAddMedication(inside, { name, kind, unit }).id;
		const values = {
			medicationId,
			startDate,
			endDate,
			notes,
			...(inToday && { startsOn: inToday === 'selected', asNeeded: inToday === 'as_needed' })
		};
		const plan = { dose, times, everyDays };
		if (!id) {
			const added = tx
				.insert(treatment)
				.values({ petId, ...values })
				.returning()
				.get();
			tx.insert(treatmentSchedule)
				.values({ treatmentId: added.id, validFrom: startDate, ...plan })
				.run();
			return added.id;
		}
		const old = treatments(inside, petId).find((t) => t.id === id);
		if (!old) return null;
		tx.update(treatment).set(values).where(eq(treatment.id, id)).run();
		const latest = old.schedules[old.schedules.length - 1];
		if (!latest.dose || !latest.times[0]) {
			completePlan(inside, id, latest, plan);
			return id;
		}
		const unchanged =
			latest.dose === dose &&
			latest.everyDays === everyDays &&
			latest.times.join() === times.join();
		if (unchanged) return id;
		moveDoses(inside, id, latest.times, times, today);
		// With nothing recorded there is no past to protect, so the plan itself is corrected.
		if (old.doses.length === 0 || latest.validFrom >= today) {
			tx.update(treatmentSchedule)
				.set(plan)
				.where(
					and(
						eq(treatmentSchedule.treatmentId, id),
						eq(treatmentSchedule.validFrom, latest.validFrom)
					)
				)
				.run();
		} else {
			tx.insert(treatmentSchedule)
				.values({ treatmentId: id, validFrom: today, ...plan })
				.run();
		}
		return id;
	});
}

const mine = (petId: string, id: string) => and(eq(treatment.id, id), eq(treatment.petId, petId));

/** Moves the last day forward, for example after a skipped dose. */
export function extendTreatment(db: Db, petId: string, id: string, days: number) {
	const endDate = db.select().from(treatment).where(mine(petId, id)).get()?.endDate;
	if (!endDate) return;
	db.update(treatment)
		.set({ endDate: addDays(endDate, days) })
		.where(mine(petId, id))
		.run();
}

/** Removes a treatment entered by mistake. One with recorded doses stays, as part of the history. */
export function removeTreatment(db: Db, petId: string, id: string) {
	const used = db.select().from(doseLog).where(eq(doseLog.treatmentId, id)).limit(1).get();
	if (!used) db.delete(treatment).where(mine(petId, id)).run();
}
