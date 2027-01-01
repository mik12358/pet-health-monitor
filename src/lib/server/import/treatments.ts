import { daysBetween, scheduleOn } from '#lib/domain/cycle.js';
import { addDays, type LocalDate } from '#lib/domain/dates.js';
import type { ImportedDay } from '#lib/domain/import.js';
import type { treatments } from '../services/treatments.js';

/** This many days without a medicine end its treatment, and the next dose starts another one. */
const PAUSE = 14;

type Known = ReturnType<typeof treatments>;
type Dose = ImportedDay['doses'][number] & { date: LocalDate };
export type NewTreatment = {
	name: string;
	unit: string | null;
	startDate: LocalDate;
	endDate: LocalDate | null;
	dose: number;
	times: string[];
	doses: Dose[];
};
export type NewDose = Pick<Dose, 'date' | 'slot' | 'amount' | 'taken'> & {
	treatmentId: string;
	name: string;
};

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/**
 * Turns the doses of a file into treatments. A dose inside a treatment that is already in the app
 * goes there, and never over one that is recorded. The others form treatments that end where one in
 * the app begins, so that two never overlap. `days` are those to save, and `file` holds them all:
 * how a treatment ends can stand in a day that is left as it is.
 */
export function planTreatments(
	known: Known,
	days: ImportedDay[],
	file: ImportedDay[],
	today: LocalDate
): { doses: NewDose[]; treatments: NewTreatment[] } {
	const added: NewDose[] = [];
	// The times already recorded, for each treatment and day.
	const recorded = new Map<string, Set<string>>();
	const slotsOf = (treatmentId: string, date: LocalDate) => {
		const key = `${treatmentId} ${date}`;
		const slots = recorded.get(key) ?? new Set();
		recorded.set(key, slots);
		return slots;
	};
	for (const { id, doses } of known) for (const d of doses) slotsOf(id, d.date).add(d.slot);
	const rest = new Map<string, Dose[]>();
	for (const { date, doses } of days) {
		for (const dose of doses) {
			const treatment = known.find(
				(t) => same(t.name, dose.name) && t.startDate <= date && (!t.endDate || date <= t.endDate)
			);
			if (!treatment) {
				const key = dose.name.toLowerCase();
				const list = rest.get(key) ?? [];
				if (!list.some((one) => one.date === date && one.slot === dose.slot)) {
					list.push({ ...dose, date });
				}
				rest.set(key, list);
				continue;
			}
			const slots = slotsOf(treatment.id, date);
			// Without a time it is the first of the plan, unless that day has some already.
			const slot = dose.slot || scheduleOn(treatment.schedules, date).times[0];
			if (dose.slot ? slots.has(slot) : slots.size) continue;
			slots.add(slot);
			const { amount, taken } = dose;
			added.push({ treatmentId: treatment.id, name: treatment.name, date, slot, amount, taken });
		}
	}

	const created = [...rest.values()].flatMap((doses) => {
		const mine = known.filter((t) => same(t.name, doses[0].name));
		const groups: Dose[][] = [];
		for (const dose of doses.toSorted((a, b) => a.date.localeCompare(b.date))) {
			const group = groups.at(-1);
			const before = group?.at(-1)?.date;
			const isNext =
				before &&
				daysBetween(before, dose.date) <= PAUSE &&
				!mine.some((t) => t.startDate > before && t.startDate <= dose.date);
			if (group && isNext) group.push(dose);
			else groups.push([dose]);
		}
		const inFile = file.flatMap(({ date, doses: all }) =>
			all.filter((dose) => same(dose.name, doses[0].name)).map((dose) => ({ ...dose, date }))
		);
		const lastInFile = inFile[inFile.length - 1].date;
		return groups.map((group, i): NewTreatment => {
			const last = group[group.length - 1].date;
			// A planned end counts, but never past the start of the treatment that follows.
			const isLatest = i === groups.length - 1 && daysBetween(last, lastInFile) <= PAUSE;
			const planned = (isLatest ? inFile : group).findLast((dose) => dose.until)?.until;
			const next = [
				...mine.map((t) => t.startDate),
				...groups.slice(i + 1).map(([one]) => one.date)
			]
				.filter((start) => start > last)
				.sort()[0];
			const end = planned && next && planned >= next ? addDays(next, -1) : planned;
			// Given up to the last day of a recent diary, it is most likely still going on.
			const goesOn =
				isLatest &&
				lastInFile === file[file.length - 1].date &&
				lastInFile >= addDays(today, -PAUSE) &&
				!next;
			return {
				name: group[0].name,
				unit: group.find((dose) => dose.unit)?.unit ?? null,
				startDate: group[0].date,
				endDate: end && end >= last ? end : goesOn ? null : last,
				dose: mostCommon(group.flatMap((dose) => dose.amount ?? [])) ?? 0,
				times: usualTimes(group),
				doses: group
			};
		});
	});
	return { doses: added, treatments: created };
}

/** How many times each value occurs, in the order in which they first do. */
function countEach<T>(values: T[]) {
	const counts = new Map<T, number>();
	for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
	return counts;
}

/** The first one, when several are as common. */
const mostCommon = <T>(values: T[]): T | undefined =>
	[...countEach(values)].sort(([, a], [, b]) => b - a)[0]?.[0];

/** The times found on at least half of the days. */
function usualTimes(doses: Dose[]) {
	const slots = doses.map((dose) => dose.slot);
	const dates = new Set(doses.map((dose) => dose.date)).size;
	const usual = [...countEach(slots)].flatMap(([slot, count]) => (count * 2 >= dates ? slot : []));
	const stated = usual.filter(Boolean).sort();
	return stated.length ? stated : [usual.length ? '' : mostCommon(slots)!];
}
