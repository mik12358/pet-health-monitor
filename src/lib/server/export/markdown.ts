import { daysBetween } from '#lib/domain/cycle.js';
import { addDays, type LocalDate } from '#lib/domain/dates.js';
import { perLocale } from '#lib/domain/per-locale.js';
import { formatWeight } from '#lib/domain/weight.js';
import {
	ageLabel,
	doseLabel,
	episodeLabels,
	labelOf,
	momentLabels,
	severityLabels,
	statusLabels
} from '#lib/labels.js';
import { m } from '#lib/paraglide/messages.js';
import { getLocale } from '#lib/paraglide/runtime.js';
import type { Db } from '../db/connect.js';
import { notesOf, recordedDays, type RecordedDay } from '../services/history.js';
import { listConditions, type Pet } from '../services/pets.js';
import { countDoses, treatments } from '../services/treatments.js';

export const sections = ['profile', 'treatments', 'summary', 'diary'] as const;
export type Section = (typeof sections)[number];
export type Period = { start: LocalDate; end: LocalDate; today: LocalDate };

/** How a date is written. The text keeps the stored form, which has one meaning only. */
type Show = (date: LocalDate) => string;
const asStored: Show = (date) => date;

const MISSING = 'n.r.';

/** Text written by a person, on one line. */
export const clean = (text: string) => text.replace(/\s*\n\s*/g, ' / ').trim();
/** Keeps a bar in a text from ending a table cell. */
const escape = (text: string | number) => String(text).replaceAll('|', '\\|');
const table = (titles: string[], rows: (string | number)[][]) =>
	[titles, titles.map(() => '---'), ...rows.map((cells) => cells.map(escape))]
		.map((cells) => `| ${cells.join(' | ')} |`)
		.join('\n');
const list = (lines: string[]) => lines.map((line) => `- ${escape(line)}`).join('\n');
const oneDecimal = perLocale(
	(locale) => new Intl.NumberFormat(locale, { maximumFractionDigits: 1, useGrouping: false })
);
export const number = (value: number) => oneDecimal(getLocale()).format(value);

/**
 * The health record as text. It explains its own units and gaps, so that a language model does not
 * have to guess them. It is written in the current language and never names the users.
 */
export function toMarkdown(db: Db, pet: Pet, period: Period, wanted: readonly Section[]): string {
	const { start, end, today } = period;
	const days = recordedDays(db, pet.id, start, end);
	const write: Record<Section, () => string> = {
		profile: () => list(profileLines(db, pet, today)),
		treatments: () => treatmentTable(db, pet, period),
		summary: () => list(summaryLines(days, period)),
		diary: () => diary(days, period)
	};
	const titles: Record<Section, () => string> = {
		profile: m.section_profile,
		treatments: m.section_treatments,
		summary: m.section_summary,
		diary: m.section_diary
	};
	const intro = [
		m.md_period({ start, end }),
		m.md_missing(),
		m.md_incomplete(),
		m.md_source()
	].join('\n');
	return [
		`# ${m.md_title({ name: escape(clean(pet.name)) })}`,
		intro,
		...sections
			.filter((section) => wanted.includes(section))
			.flatMap((section) => [`## ${titles[section]()}`, write[section]() || m.md_none()])
	]
		.join('\n\n')
		.concat('\n');
}

export function profileLines(db: Db, pet: Pet, today: LocalDate, show = asStored) {
	const lines: string[] = [];
	if (pet.birthDate) {
		const values = { date: show(pet.birthDate), age: ageLabel(pet.birthDate, today) };
		lines.push(pet.birthDateEstimated ? m.md_born_estimated(values) : m.md_born(values));
	}
	if (pet.breed) lines.push(`${m.breed()}: ${clean(pet.breed)}`);
	if (pet.sex) lines.push(`${m.sex()}: ${pet.sex === 'female' ? m.sex_female() : m.sex_male()}`);
	if (pet.neutered !== null) lines.push(`${m.neutered()}: ${pet.neutered ? m.yes() : m.no()}`);
	if (pet.notes) lines.push(`${m.notes()}: ${clean(pet.notes)}`);
	for (const item of listConditions(db, pet.id)) {
		const details = [
			statusLabels[item.status]().toLowerCase(),
			item.diagnosedOn && m.md_diagnosed({ date: show(item.diagnosedOn) }),
			item.notes && clean(item.notes)
		];
		lines.push(
			`${m.condition_name()}: ${clean(item.name)} (${details.filter(Boolean).join(', ')})`
		);
	}
	return lines;
}

/** The treatments in force during any of the periods, which are in order: name, plan, first and last day, notes. */
export function treatmentPlans(
	db: Db,
	pet: Pet,
	periods: Pick<Period, 'start' | 'end'>[],
	show = asStored
) {
	// The doses are those of the whole span, which is all that the caller can count.
	const span = { start: periods[0].start, end: periods[periods.length - 1].end };
	const inPeriod = treatments(db, pet.id, span).filter((t) =>
		periods.some(({ start, end }) => t.startDate <= end && (!t.endDate || t.endDate >= start))
	);
	return inPeriod.map((t) => {
		// Every version of the plan that was in force then. The first also holds for earlier days.
		const versions = t.schedules.filter((s, i) =>
			periods.some(
				({ start, end }) =>
					(i === 0 || s.validFrom <= end) &&
					(!t.schedules[i + 1] || t.schedules[i + 1].validFrom > start)
			)
		);
		const plans = versions.map((s, i) =>
			[
				i > 0 && m.md_from({ date: show(s.validFrom) }),
				doseLabel(s.dose, clean(t.unit), getLocale()),
				s.times[0] ? m.md_times({ times: s.times.join(', ') }) : m.time_unstated(),
				s.everyDays > 1 && m.every_n_days({ days: s.everyDays })
			]
				.filter(Boolean)
				.join(' ')
		);
		return {
			treatment: t,
			name: clean(t.name),
			plan: plans.join('; '),
			from: show(t.startDate),
			to: t.endDate ? show(t.endDate) : m.md_ongoing(),
			notes: clean(t.notes ?? '')
		};
	});
}

function treatmentTable(db: Db, pet: Pet, period: Period) {
	const rows = treatmentPlans(db, pet, [period]).map(
		({ treatment, name, plan, from, to, notes }) => {
			const { taken, skipped, missing } = countDoses(
				treatment,
				period.start,
				period.end,
				period.today
			);
			return [name, plan, from, to, taken, skipped, missing, notes];
		}
	);
	if (!rows.length) return '';
	const titles = [
		m.md_medicine(),
		m.dose(),
		m.export_start(),
		m.export_end(),
		m.md_taken(),
		m.md_skipped(),
		MISSING,
		m.notes()
	];
	return `${table(titles, rows)}\n\n${m.md_counted()}`;
}

export function summaryLines(
	days: RecordedDay[],
	{ start, end }: Pick<Period, 'start' | 'end'>,
	show = asStored
) {
	if (!days.length) return [];
	const lines = [
		m.md_recorded_days({
			days: days.length,
			total: daysBetween(start, end) + 1,
			confirmed: days.filter((day) => day.confirmed).length
		})
	];
	for (const [key, label] of [
		['pee', m.pee],
		['poop', m.poop]
	] as const) {
		const values = days.map((day) => day[key]).filter((value) => value !== null);
		if (!values.length) continue;
		lines.push(
			m.md_average({
				what: label(),
				average: number(values.reduce((a, b) => a + b) / values.length),
				min: Math.min(...values),
				max: Math.max(...values),
				days: values.length
			})
		);
	}
	const weights = days.flatMap(({ date, weight }) => (weight === null ? [] : [{ date, weight }]));
	if (weights.length) {
		const [first, last] = [weights[0], weights[weights.length - 1]];
		lines.push(
			m.md_weight({
				first: formatWeight(first.weight, getLocale()),
				firstDate: show(first.date),
				last: formatWeight(last.weight, getLocale()),
				lastDate: show(last.date),
				count: weights.length
			})
		);
	}
	lines.push(m.md_episodes({ list: episodeCounts(days) || '0' }));
	return lines;
}

/** How many episodes of each type, such as "vomito 2, diarrea 1". */
export function episodeCounts(days: RecordedDay[]) {
	const episodes = new Map<string, number>();
	for (const { type } of days.flatMap((day) => day.episodes)) {
		episodes.set(type, (episodes.get(type) ?? 0) + 1);
	}
	return [...episodes]
		.map(([type, count]) => `${clean(labelOf(episodeLabels, type)).toLowerCase()} ${count}`)
		.join(', ');
}

function diary(days: RecordedDay[], { start, end }: Period) {
	if (!days.length) return '';
	const rows: (string | number)[][] = [];
	const gap = (from: LocalDate, to: LocalDate) => {
		if (from > to) return;
		const dates = from === to ? from : `${from} / ${to}`;
		rows.push([dates, MISSING, MISSING, MISSING, MISSING, MISSING, m.md_no_data()]);
	};
	let next = start;
	for (const day of days) {
		gap(next, addDays(day.date, -1));
		rows.push([
			day.date,
			day.meals.map(mealText).join('; ') || MISSING,
			day.pee ?? MISSING,
			day.poop ?? MISSING,
			day.weight === null ? MISSING : formatWeight(day.weight, getLocale()),
			day.doses.map(doseText).join('; ') || MISSING,
			[
				...day.episodes.map(episodeText),
				...notesOf(day).map(clean),
				...(day.confirmed ? [] : [m.md_incomplete_day()])
			].join('. ')
		]);
		next = addDays(day.date, 1);
	}
	gap(next, end);
	return table(
		[
			m.field_date(),
			m.md_eaten(),
			m.pee(),
			m.poop(),
			m.weight(),
			m.csv_medicines(),
			m.notes_and_episodes()
		],
		rows
	);
}

export function mealText({ food, offered, eaten, moment }: RecordedDay['meals'][number]) {
	const grams =
		eaten !== null && offered !== null && eaten !== offered
			? m.md_given({ eaten: number(eaten), offered: number(offered) })
			: (eaten ?? offered);
	const time = moment && `(${labelOf(momentLabels, moment).toLowerCase()})`;
	return [clean(food), grams, time].filter((part) => part !== null).join(' ');
}

export function doseText({ name, unit, dose, slot, taken }: RecordedDay['doses'][number]) {
	const amount = !dose ? '' : ` ${doseLabel(dose, clean(unit), getLocale())}`;
	return `${[clean(name), slot].filter(Boolean).join(' ')}${taken ? amount : `, ${m.dose_skipped()}`}`;
}

export function episodeText({ type, time, severity, notes }: RecordedDay['episodes'][number]) {
	return [
		clean(labelOf(episodeLabels, type)),
		time,
		labelOf(severityLabels, severity).toLowerCase(),
		notes && clean(notes)
	]
		.filter(Boolean)
		.join(', ');
}
