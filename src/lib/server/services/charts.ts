import { daysOf, mean, movingAverage, weeksOf, type Bucket } from '#lib/domain/charts.js';
import { daysBetween } from '#lib/domain/cycle.js';
import { addDays, type LocalDate } from '#lib/domain/dates.js';
import { episodeTypes, foodKinds } from '#lib/domain/options.js';
import type { Db } from '../db/connect.js';
import { recordedDays, type RecordedDay } from './history.js';
import { countDoses, treatments } from './treatments.js';

/** Longer periods show one bar for each week, because days would be too thin to read. */
const MAX_DAILY = 120;

type DayMark = 'episode' | 'note' | 'recorded' | 'incomplete' | 'none';

export function markOf(day: RecordedDay | undefined): DayMark {
	if (!day) return 'none';
	if (day.episodes.length) return 'episode';
	if (day.notes.length || day.freeNote) return 'note';
	return day.confirmed ? 'recorded' : 'incomplete';
}

/** Grams for each kind of food, or null when no meal has a quantity. */
function gramsByKind(day: RecordedDay | undefined) {
	const known = (day?.meals ?? []).flatMap(({ kind, eaten, offered }) => {
		const grams = eaten ?? offered;
		return grams === null ? [] : [{ kind, grams }];
	});
	if (!known.length) return null;
	return foodKinds.map((kind) =>
		known.filter((one) => one.kind === kind).reduce((sum, { grams }) => sum + grams, 0)
	);
}

/** Everything the charts show for a period. Null always means "not recorded". */
export function chartData(
	db: Db,
	petId: string,
	start: LocalDate,
	end: LocalDate,
	today: LocalDate
) {
	// Six more days before the period feed the first moving averages.
	const lead = 6;
	const days = new Map(
		recordedDays(db, petId, addDays(start, -lead), end).map((day) => [day.date, day])
	);
	const dates = daysOf(start, end);
	const weekly = dates.length > MAX_DAILY;
	const buckets: Bucket[] = weekly ? weeksOf(start, end) : dates.map((d) => ({ start: d, end: d }));
	const inBucket = (bucket: Bucket) => daysOf(bucket.start, bucket.end).map((d) => days.get(d));

	const counts = (key: 'pee' | 'poop') => {
		const daily = dates.map((date) => days.get(date)?.[key] ?? null);
		const before = daysOf(addDays(start, -lead), addDays(start, -1));
		return {
			values: buckets.map((bucket) => mean(inBucket(bucket).map((day) => day?.[key] ?? null))),
			moving: weekly
				? null
				: movingAverage([...before.map((date) => days.get(date)?.[key] ?? null), ...daily]),
			average: mean(daily)
		};
	};

	const food = buckets.map((bucket) => {
		const grams = inBucket(bucket)
			.map(gramsByKind)
			.filter((one) => one !== null);
		return grams.length ? foodKinds.map((_, i) => mean(grams.map((one) => one[i])) ?? 0) : null;
	});

	const weeks = weeksOf(start, end);
	const known: readonly string[] = episodeTypes;
	const episodes = weeks.map((week) => {
		const types = inBucket(week).flatMap((day) => day?.episodes.map(({ type }) => type) ?? []);
		return episodeTypes.map(
			(type) => types.filter((one) => (known.includes(one) ? one : 'other') === type).length
		);
	});

	const inPeriod = treatments(db, petId, { start, end }).filter(
		(t) => t.startDate <= end && (!t.endDate || t.endDate >= start)
	);
	const notes = new Map<string, number>();
	for (const text of dates.flatMap((date) => days.get(date)?.notes ?? [])) {
		notes.set(text, (notes.get(text) ?? 0) + 1);
	}

	return {
		weekly,
		dates,
		buckets,
		weeks,
		weight: dates.map((date) => days.get(date)?.weight ?? null),
		pee: counts('pee'),
		poop: counts('poop'),
		food,
		episodes,
		bands: inPeriod.map(({ id, name, startDate, endDate }) => ({
			id,
			name,
			from: Math.max(0, daysBetween(start, startDate)),
			to: endDate && endDate < end ? daysBetween(start, endDate) : dates.length - 1
		})),
		adherence: inPeriod
			.map((t) => {
				const doses = countDoses(t, start, end, today);
				const planned = doses.taken + doses.skipped + doses.missing;
				return { id: t.id, name: t.name, ...doses, planned };
			})
			.filter(({ planned }) => planned > 0),
		marks: dates.map((date) => markOf(days.get(date))),
		notes: [...notes].map(([text, count]) => ({ text, count })).sort((a, b) => b.count - a.count)
	};
}
