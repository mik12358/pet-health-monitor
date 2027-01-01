import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import pdfmake from 'pdfmake';
import type { Content, TableCell, TDocumentDefinitions } from 'pdfmake/interfaces.js';
import { barOption, LANE, stackOption, weightOption } from '#lib/components/charts/options.js';
import { daysOf, mean } from '#lib/domain/charts.js';
import { addDays, formatDayMonth, formatShortDate, type LocalDate } from '#lib/domain/dates.js';
import { formatMonth, monthBounds, type Month } from '#lib/domain/months.js';
import { episodeTypes, foodKinds } from '#lib/domain/options.js';
import { formatWeight } from '#lib/domain/weight.js';
import { episodeLabels, kindLabels } from '#lib/labels.js';
import { m } from '#lib/paraglide/messages.js';
import { getLocale, type Locale } from '#lib/paraglide/runtime.js';
import type { Db } from '../db/connect.js';
import { chartData } from '../services/charts.js';
import { notesOf, recordedDays, type RecordedDay } from '../services/history.js';
import type { Pet } from '../services/pets.js';
import { chartImage, colors } from './chart-image.js';
import { inLanguage } from './language.js';
import {
	clean,
	doseText,
	episodeCounts,
	episodeText,
	mealText,
	number,
	profileLines,
	summaryLines,
	treatmentPlans
} from './markdown.js';

const FONT = 'Roboto';
const fonts = join(
	dirname(createRequire(import.meta.url).resolve('pdfmake/package.json')),
	'fonts/Roboto'
);
pdfmake.setFonts({
	[FONT]: {
		normal: join(fonts, 'Roboto-Regular.ttf'),
		bold: join(fonts, 'Roboto-Medium.ttf')
	}
});
// The report is made of text and drawings only, so nothing else may be read or downloaded.
pdfmake.setUrlAccessPolicy(() => false);
pdfmake.setLocalAccessPolicy((path) => path.startsWith(fonts));

const MARGIN = 36;
const WIDTH = 595.28 - 2 * MARGIN; // of the text on an A4 page
const GAP = 16;
const HALF = (WIDTH - GAP) / 2;
const DATE = 60; // the width of a column of dates
const MISSING = '–';
const series = ['series-1', 'series-2', 'series-3', 'series-other'] as const;
const seriesColors = series.map((name) => `var(--${name})`);

type Charts = ReturnType<typeof chartData>;
type MonthData = {
	month: Month;
	start: LocalDate;
	end: LocalDate;
	days: RecordedDay[];
	charts: Charts;
};

/** The report of the chosen months, in `language`. It never names the users. */
export function toPdf(
	db: Db,
	pet: Pet,
	months: Month[],
	today: LocalDate,
	language: Locale
): Promise<Buffer> {
	return pdfmake.createPdf(inLanguage(language, () => report(db, pet, months, today))).getBuffer();
}

/** The contents of the report. Months are in order and hold no day after `today`. */
export function report(db: Db, pet: Pet, months: Month[], today: LocalDate): TDocumentDefinitions {
	const locale = getLocale();
	const show = (date: LocalDate) => formatShortDate(date, locale);
	const data = months.map((month): MonthData => {
		const { start, end } = monthBounds(month, today);
		return {
			month,
			start,
			end,
			days: recordedDays(db, pet.id, start, end),
			charts: chartData(db, pet.id, start, end, today)
		};
	});
	const title = m.pdf_heading({ name: clean(pet.name) });
	const names = months.map((month) => formatMonth(month, locale)).join(', ');
	const profile = profileLines(db, pet, today, show);
	return {
		pageSize: 'A4',
		pageMargins: [MARGIN, MARGIN, MARGIN, MARGIN + 8],
		language: locale,
		info: { title: `${title}, ${names}`, creator: m.app_name() },
		defaultStyle: { font: FONT, fontSize: 9, color: colors.ink, lineHeight: 1.15 },
		styles: {
			title: { fontSize: 20, bold: true },
			heading: { fontSize: 13, bold: true, margin: [0, 14, 0, 4] },
			chart: { fontSize: 10, bold: true },
			small: { fontSize: 8, color: colors.muted },
			head: { fontSize: 8, bold: true, color: colors.muted }
		},
		// A heading never stays alone at the end of a page.
		pageBreakBefore: (node, nodes) =>
			node.headlineLevel === 1 && nodes.getFollowingNodesOnPage().length === 0,
		footer: (page, count) => ({
			columns: [title, { text: `${page} / ${count}`, alignment: 'right' }],
			style: 'small',
			margin: [MARGIN, 12, MARGIN, 0]
		}),
		content: [
			{ text: title, style: 'title' },
			{ text: m.pdf_covers({ months: names }), margin: [0, 4, 0, 4] },
			{
				text: `${m.pdf_created({ date: show(today) })}. ${m.pdf_legend()} ${m.md_source()}`,
				style: 'small'
			},
			...(profile.length ? [heading(m.section_profile()), { ul: profile }] : []),
			...treatmentSection(db, pet, data, show),
			...(data.length > 1 ? comparison(db, pet, data, today, locale) : []),
			...data.flatMap((month, i) => monthSection(month, data.length > 1 || i > 0, locale))
		]
	};
}

const heading = (text: string): Content => ({ text, style: 'heading', headlineLevel: 1 });

/** The width of each column that gets an equal part of what `fixed` ones leave, padding aside. */
const share = (fixed: number[], count = 1) =>
	(WIDTH - fixed.reduce((a, b) => a + b, 0) - (fixed.length + count) * 8 + 4) / count;

/**
 * A table with thin lines whose titles come back on every page. Every width is a number, because a
 * flexible column grows with a long word, such as an address, and pushes the others off the page.
 */
function table(widths: number[], titles: string[], rows: TableCell[][]): Content {
	return {
		table: {
			headerRows: 1,
			dontBreakRows: true,
			keepWithHeaderRows: 1,
			widths,
			body: [titles.map((text) => ({ text, style: 'head' })), ...rows]
		},
		layout: {
			hLineWidth: (i) => (i === 0 ? 0 : 0.5),
			vLineWidth: () => 0,
			hLineColor: () => colors.line,
			paddingLeft: (i) => (i === 0 ? 0 : 4),
			paddingRight: () => 4,
			paddingTop: () => 3,
			paddingBottom: () => 2
		}
	};
}

function treatmentSection(
	db: Db,
	pet: Pet,
	data: MonthData[],
	show: (date: LocalDate) => string
): Content[] {
	// A treatment can fall between two chosen months, so each month is a period of its own.
	const plans = treatmentPlans(db, pet, data, show);
	if (!plans.length) return [];
	const rows = plans.map(({ name, plan, from, to, notes }) => [
		{ text: name, bold: true },
		plan,
		from,
		to,
		notes
	]);
	const titles = [m.md_medicine(), m.dose(), m.export_start(), m.export_end(), m.notes()];
	const text = share([DATE, DATE], 3);
	return [heading(m.section_treatments()), table([text, text, DATE, DATE, text], titles, rows)];
}

function comparison(
	db: Db,
	pet: Pet,
	data: MonthData[],
	today: LocalDate,
	locale: Locale
): Content[] {
	const rows = data.map(({ month, start, end, days, charts }) => {
		const weights = days.flatMap(({ weight }) => (weight === null ? [] : [weight]));
		const ends = [...new Set([weights[0], weights[weights.length - 1]])].filter(Boolean);
		// One value for each recorded day, then their mean, as in the charts.
		const food = mean(charts.food.map((row) => row && row.reduce((a, b) => a + b, 0)));
		const planned = charts.adherence.reduce((sum, one) => sum + one.planned, 0);
		const taken = charts.adherence.reduce((sum, one) => sum + one.taken, 0);
		return [
			{ text: formatMonth(month, locale), bold: true },
			`${days.length} / ${daysOf(start, end).length}`,
			orMissing(charts.pee.average),
			orMissing(charts.poop.average),
			food === null ? MISSING : number(Math.round(food)),
			ends.map((grams) => formatWeight(grams, locale)).join(' – ') || MISSING,
			episodeCounts(days) || (days.length ? '0' : MISSING),
			planned ? m.pdf_doses_of({ taken, planned }) : MISSING
		];
	});
	const titles = [
		m.pdf_month(),
		m.pdf_days(),
		m.pdf_pee(),
		m.pdf_poop(),
		m.pdf_food(),
		m.pdf_weight(),
		m.pdf_episodes(),
		m.pdf_doses()
	];
	const [first, last] = [data[0], data[data.length - 1]];
	const whole = chartData(db, pet.id, first.start, last.end, today);
	// Months that were not chosen stay out of the line too.
	const chosen = new Set(data.map(({ month }) => month));
	const weight = whole.weight.map((grams, i) =>
		chosen.has(whole.dates[i].slice(0, 7)) ? grams : null
	);
	return [
		heading(m.pdf_compare()),
		table([68, 44, 40, 44, 44, 60, share([68, 44, 40, 44, 44, 60, 50]), 50], titles, rows),
		...(weight.some((grams) => grams !== null)
			? [{ ...weightChart({ ...whole, weight }, locale), margin: [0, 16, 0, 0] } as Content]
			: [])
	];
}

const orMissing = (value: number | null) => (value === null ? MISSING : number(value));

function monthSection(data: MonthData, newPage: boolean, locale: Locale): Content[] {
	const { month, start, end, days, charts } = data;
	const labels = charts.buckets.map((day) => formatDayMonth(day.start, locale));
	const missing = { name: m.not_recorded(), color: 'line' } as const;
	const halves: Content[] = [];
	for (const [key, title] of [
		['pee', m.pee()],
		['poop', m.poop()]
	] as const) {
		const { values, moving, average } = charts[key];
		if (average === null) continue;
		halves.push(
			chart(title, barOption(labels, values, moving), HALF, 130, {
				note: m.chart_average({ average: number(average) }),
				legend: [{ name: m.chart_moving_average(), color: 'ink' }, missing]
			})
		);
	}
	if (charts.food.some((row) => row)) {
		halves.push(
			chart(m.chart_food(), stackOption(labels, charts.food, seriesColors), HALF, 130, {
				note: m.chart_food_unit(),
				legend: [
					...foodKinds
						.map((kind, i) => ({ name: kindLabels[kind](), color: series[i], layer: i }))
						.filter(({ layer }) => charts.food.some((row) => row?.[layer])),
					missing
				]
			})
		);
	}
	const total = charts.episodes.flat().reduce((a, b) => a + b, 0);
	if (total) {
		const weeks = charts.weeks.map((week) => formatDayMonth(week.start, locale));
		halves.push(
			chart(m.chart_episodes(), stackOption(weeks, charts.episodes, seriesColors), HALF, 130, {
				note: m.chart_total({ count: total }),
				legend: episodeTypes
					.map((type, i) => ({ name: episodeLabels[type](), color: series[i], layer: i }))
					.filter(({ layer }) => charts.episodes.some((row) => row[layer]))
			})
		);
	}
	const pairs: Content[] = [];
	for (let i = 0; i < halves.length; i += 2) {
		pairs.push({
			columns: [
				{ stack: [halves[i]], width: HALF },
				{ stack: halves.slice(i + 1, i + 2), width: HALF }
			],
			columnGap: GAP,
			unbreakable: true,
			margin: [0, 10, 0, 0]
		});
	}
	const name = formatMonth(month, locale);
	return [
		{
			text: name.charAt(0).toUpperCase() + name.slice(1),
			style: 'title',
			fontSize: 16,
			margin: [0, newPage ? 0 : 18, 0, 6],
			pageBreak: newPage ? 'before' : undefined
		},
		days.length
			? { ul: summaryLines(days, { start, end }, (date) => formatDayMonth(date, locale)) }
			: m.md_none(),
		...(charts.adherence.length
			? [
					heading(m.chart_adherence()),
					{
						ul: charts.adherence.map((item) => [
							{
								text: [
									{ text: clean(item.name), bold: true },
									`: ${m.chart_adherence_detail(item)}`
								]
							}
						])
					}
				]
			: []),
		...(charts.weight.some((grams) => grams !== null)
			? [{ ...weightChart(charts, locale), margin: [0, 14, 0, 0] } as Content]
			: []),
		...pairs,
		...(days.length ? [heading(`${m.pdf_diary()}, ${name}`), diary(data, locale)] : [])
	];
}

type ChartText = { note: string; legend?: { name: string; color: keyof typeof colors }[] };

function chart(
	title: string,
	option: Parameters<typeof chartImage>[0],
	width: number,
	height: number,
	{ note, legend = [] }: ChartText
) {
	// Drawn larger than it is printed, so that its texts match those around it.
	const scale = 1.5;
	return {
		stack: [
			{ text: title, style: 'chart' },
			{ text: note, style: 'small' },
			{
				text: legend.flatMap(({ name, color }) => [
					{ text: '■ ', color: colors[color] },
					{ text: `${name}    ` }
				]),
				style: 'small'
			},
			{ svg: chartImage(option, width * scale, height * scale, FONT), width }
		],
		unbreakable: true
	} satisfies Content;
}

function weightChart({ dates, weight, bands }: Charts, locale: Locale) {
	const labels = dates.map((date) => formatDayMonth(date, locale));
	const kilograms = weight.map((grams) => (grams === null ? null : grams / 1000));
	return chart(
		bands.length ? m.chart_weight() : m.weight(),
		weightOption(labels, kilograms, bands, locale),
		WIDTH,
		120 + (bands.length * LANE) / 1.5,
		{ note: m.chart_weight_unit() }
	);
}

/**
 * A line of a note that a column about medicines became, such as "Farmaci e integratori: Sciroppo A".
 * Imported diaries hold some medicines only there. The title must say nothing else, because a line
 * such as "Medicina rifiutata: vomito" would change its meaning without it.
 */
const MEDICINE_NOTE =
	/^(?:(?:farmac|medicin|medicament|integrator|terapi|medication|supplement)\p{L}*(?:\s*[,/&]\s*|\s+(?:ed?|and)\s+)?)+:\s+(.+)$/iu;

/** What a day says about medicines, recorded or written in its notes, and the notes that remain. */
export function medicinesOf(day: RecordedDay) {
	const medicines = day.doses.map(doseText);
	const notes: string[] = [];
	for (const note of notesOf(day)) {
		const rest: string[] = [];
		for (const line of note.split('\n')) {
			const found = MEDICINE_NOTE.exec(line.trim());
			if (found) medicines.push(`${found[1].trim()} ${m.pdf_from_notes()}`);
			else rest.push(line);
		}
		const text = clean(rest.join('\n'));
		if (text) notes.push(text);
	}
	return { medicines, notes };
}

function diary({ start, end, days }: MonthData, locale: Locale): Content {
	const weekday = new Intl.DateTimeFormat(locale, { weekday: 'short', timeZone: 'UTC' });
	const dayName = (date: LocalDate) =>
		`${weekday.format(new Date(`${date}T00:00:00Z`))} ${Number(date.slice(8))}`;
	const rows: TableCell[][] = [];
	const gap = (from: LocalDate, to: LocalDate) => {
		if (from > to) return;
		const dates = from === to ? dayName(from) : `${dayName(from)} – ${dayName(to)}`;
		rows.push([
			{ text: `${dates}: ${m.pdf_no_data()}`, colSpan: 7, color: colors.muted },
			...Array.from({ length: 6 }, () => '')
		]);
	};
	const lines = (texts: string[]): TableCell => (texts.length ? { stack: texts } : MISSING);
	let next = start;
	for (const day of days) {
		gap(next, addDays(day.date, -1));
		const { medicines, notes } = medicinesOf(day);
		const remarks: Content[] = [...day.episodes.map(episodeText), ...notes];
		if (!day.confirmed) remarks.push({ text: m.pdf_incomplete(), color: colors.muted });
		rows.push([
			{ text: dayName(day.date), bold: true },
			lines(medicines),
			lines(day.meals.map(mealText)),
			String(day.pee ?? MISSING),
			String(day.poop ?? MISSING),
			day.weight === null ? MISSING : formatWeight(day.weight, locale),
			{ stack: remarks }
		]);
		next = addDays(day.date, 1);
	}
	gap(next, end);
	return table(
		[34, 138, 110, 24, 34, 28, share([34, 138, 110, 24, 34, 28])],
		[
			m.pdf_day(),
			m.csv_medicines(),
			m.food(),
			m.pee(),
			m.poop(),
			m.weight(),
			m.notes_and_episodes()
		],
		rows
	);
}
