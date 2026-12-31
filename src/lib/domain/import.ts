import { isLocalDate, type LocalDate } from './dates.js';
import { TIME, type episodeTypes } from './options.js';

export type Cell = string | number | boolean | Date | null;
/** One table of a file. `row` is the number that a person sees in Excel. */
export type Table = { name: string; headers: string[]; rows: { row: number; cells: Cell[] }[] };

export const importFields = [
	'ignore',
	'date',
	'pee',
	'poop',
	'weight',
	'food',
	'grams',
	'food_column',
	'episode',
	'notes',
	'titled_note',
	'doses'
] as const;
export type ImportField = (typeof importFields)[number];
export type DateOrder = 'dmy' | 'mdy';

export type ImportedDay = {
	date: LocalDate;
	pee: number | null;
	poop: number | null;
	weight: number | null;
	notes: string[];
	meals: { food: string; grams: number | null }[];
	episodes: { type: string; time: string | null; notes: string | null }[];
	/** An empty slot and a null amount mean that the file does not say them. */
	doses: {
		name: string;
		slot: string;
		amount: number | null;
		unit: string | null;
		taken: boolean;
		/** The planned last day of the treatment, when the file says it. */
		until?: LocalDate;
	}[];
};
export type Problem = {
	row: number;
	header: string;
	value: string;
	reason:
		| 'date'
		| 'future'
		| 'count'
		| 'weight'
		| 'grams'
		| 'grams_without_food'
		| 'long_notes'
		| 'medicine';
};

const NOT_RECORDED = /^(|-+|–|—|\?|n\.?\s?r\.?|n\.?\s?d\.?|n\/a|null)$/i;
const YES = /^(x|s[iì]|yes|y|true|vero|✓|✔|ok)$/i;
const NO = /^(no|n|false|falso|nessun[oa]?|none)$/i;

/** The text of a cell, empty when it says that nothing was recorded. */
export function cellText(cell: Cell): string {
	if (cell instanceof Date) return new Date(cell.getTime() + 500).toISOString().slice(0, 10);
	const text = String(cell ?? '').trim();
	return NOT_RECORDED.test(text) ? '' : text;
}

/** A number written the Italian or the English way, with an optional unit after it. */
function parseNumber(cell: Cell, unit = ''): number | null {
	if (typeof cell === 'number') return cell;
	const match = new RegExp(`^(\\d+(?:[.,]\\d+)?)\\s*(?:${unit})?$`, 'i').exec(cellText(cell));
	return match ? Number(match[1].replace(',', '.')) : null;
}

const months = 'gen feb mar apr mag giu lug ago set ott nov dic'.split(' ');
const englishMonths = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');
const TWO_NUMBERS = /^(\d{1,2})[/.\- ](\d{1,2})[/.\- ](\d{2}|\d{4})(?:[ T,].*)?$/;

const build = (year: number, month: number, day: number): LocalDate | null => {
	const pad = (n: number) => String(n).padStart(2, '0');
	const date = `${year < 100 ? 2000 + year : year}-${pad(month)}-${pad(day)}`;
	return isLocalDate(date) ? date : null;
};

export function parseDate(cell: Cell, order: DateOrder): LocalDate | null {
	const text = cellText(cell);
	const iso = /^(\d{4})[/.-](\d{1,2})[/.-](\d{1,2})(?:[ T,].*)?$/.exec(text);
	if (iso) return build(Number(iso[1]), Number(iso[2]), Number(iso[3]));
	const numbers = TWO_NUMBERS.exec(text)?.slice(1).map(Number);
	if (numbers) {
		const [a, b, year] = numbers;
		return order === 'dmy' ? build(year, b, a) : build(year, a, b);
	}
	const words =
		/^(?:\p{L}+[ ,]+)?(\d{1,2})[°º]?[ \-/]+(\p{L}{3})\p{L}*\.?[ \-/,]+(\d{2}|\d{4})$/u.exec(text);
	if (!words) return null;
	const name = words[2].toLowerCase();
	const month = Math.max(months.indexOf(name), englishMonths.indexOf(name)) + 1;
	return month ? build(Number(words[3]), month, Number(words[1])) : null;
}

/** Day first, unless a date in the column is only possible with the month first. */
export function detectDateOrder(cells: Cell[]): DateOrder {
	const pairs = cells.map((cell) => TWO_NUMBERS.exec(cellText(cell))).filter((match) => !!match);
	const dayFirst = pairs.some((match) => Number(match[1]) > 12);
	return !dayFirst && pairs.some((match) => Number(match[2]) > 12) ? 'mdy' : 'dmy';
}

/** Undefined means that the cell makes no sense, null that nothing was recorded. */
export function parseCount(cell: Cell): number | null | undefined {
	const text = cellText(cell);
	if (!text) return null;
	if (YES.test(text)) return 1;
	if (NO.test(text)) return 0;
	const count = parseNumber(cell);
	return count !== null && Number.isInteger(count) && count >= 0 && count <= 50 ? count : undefined;
}

/** Grams, from kilograms ("4,15", "4.15 kg") or grams (4150, "4.150 g"). */
export function parseImportedWeight(cell: Cell): number | null | undefined {
	const text = cellText(cell);
	if (!text) return null;
	const thousands = /^(\d{1,2})[.,](\d{3})\s*(?:g|gr|grammi)$/i.exec(text);
	const value = thousands
		? Number(thousands[1] + thousands[2])
		: parseNumber(cell, 'kg|chili|g|gr|grammi');
	if (value === null) return undefined;
	const isKilograms = /(kg|chili)$/i.test(text);
	const isGrams = /\d\s*(g|gr|grammi)$/i.test(text) || (value >= 50 && !isKilograms);
	const grams = isGrams ? value : value * 1000;
	// Numbers between the two readings, such as 35, are more likely a mistake than a weight.
	return grams >= 50 && grams <= 30_000 ? Math.round(grams) : undefined;
}

const parseGrams = (cell: Cell) => {
	if (!cellText(cell)) return null;
	const grams = parseNumber(cell, 'g|gr|grammi|grams');
	return grams !== null && grams >= 0 && grams <= 2000 ? grams : undefined;
};

/** Foods in one cell, such as "Umido renal 80 g; Crocchette 30". */
export function parseFoods(cell: Cell): { food: string; grams: number | null }[] {
	// A comma separates foods only next to a quantity, because it can also be part of a name.
	return cellText(cell)
		.replace(/(\d\s*(?:g|gr|grammi|grams)?)\s*,(?:\s*(?=\p{L})|\s+(?=\d))/giu, '$1;')
		.replace(/,\s*(?=\d+(?:[.,]\d+)?\s*(?:g|gr|grammi|grams)\s)/gi, ';')
		.split(/[;+\n]/)
		.map((part) => part.trim())
		.filter((part) => part && !NO.test(part))
		.map((part) => {
			const first = /^(\d+(?:[.,]\d+)?)\s*(?:g|gr|grammi|grams)\s+(?:di\s+|of\s+)?(.+)$/i.exec(
				part
			);
			if (first) part = `${first[2]} ${first[1]}`;
			const match = /^(.+?)[\s:,(]+(\d+(?:[.,]\d+)?)\s*(?:g|gr|grammi|grams)?\)?$/i.exec(part);
			const grams = match ? Number(match[2].replace(',', '.')) : null;
			return match && grams !== null && grams <= 2000
				? { food: match[1].trim().slice(0, 80), grams }
				: { food: part.slice(0, 80), grams: null };
		});
}

const guesses: [RegExp, ImportField][] = [
	[/^(data|date|giorno|day)\b/i, 'date'],
	[/\b(pip[iì]|urin\w*|minzion\w*|pee)/i, 'pee'],
	[/\b(cacc\w*|fec[ei]|pup[uù]|poop|stools?)/i, 'poop'],
	[/\bpeso\b.*\b(cib|papp|past|aliment|crocc|umid|secc)/i, 'grams'],
	[/\b(peso|weight)\b/i, 'weight'],
	[/\b(vomit\w*|diarr\w*|episod\w*)/i, 'episode'],
	[/\b(gramm\w*|grams?|quantit\w*|amount)/i, 'grams'],
	[/\b(cib[oi]|papp[ae]|past[oi]|aliment\w*|foods?|meals?)\b/i, 'food'],
	[/^(medicin[ae]|medicines?|cur[ae]|treatments?)$/i, 'doses'],
	[/^(umid|secc|crocch|bustin|scatolett|snack|wet|dry|kibble)/i, 'food_column'],
	// Kept as text, with its title, because a treatment can't be told from a cell.
	[
		/\b(farmac\w*|medicin\w*|terapi\w*|integrator\w*|visit\w*|veterinari\w*|medication\w*|supplements?|vet)\b/i,
		'titled_note'
	],
	[/\b(not[aei]|notes|osservazion\w*|comment\w*)\b/i, 'notes']
];

/** A field for every column, from past imports and then from the titles. */
export function guessFields(table: Table, known: Record<string, string> = {}): ImportField[] {
	const fields = table.headers.map((header): ImportField => {
		const before = importFields.find((field) => field === known[header]);
		// Blood in the urine is an episode, even if the title names the urine.
		if (!before && /sangu|blood/i.test(header)) return 'episode';
		return before ?? guesses.find(([pattern]) => pattern.test(header))?.[1] ?? 'ignore';
	});
	// A title such as "Consistenza feci" names the poop, but its cells hold words.
	const parsers = {
		pee: parseCount,
		poop: parseCount,
		weight: parseImportedWeight,
		food_column: parseGrams
	};
	fields.forEach((field, i) => {
		if (known[table.headers[i]] || !(field in parsers)) return;
		const cells = table.rows.map((row) => row.cells[i] ?? null).filter((cell) => cellText(cell));
		const read = parsers[field as keyof typeof parsers];
		const wrong = cells.filter((cell) => read(cell) === undefined).length;
		if (wrong > cells.length / 2) fields[i] = field === 'food_column' ? 'food' : 'titled_note';
	});
	for (const single of ['date', 'pee', 'poop', 'weight'] as const) {
		const first = fields.indexOf(single);
		fields.forEach((field, i) => field === single && i > first && (fields[i] = 'ignore'));
	}
	if (!fields.includes('date')) {
		const dates = table.headers.map(
			(_, i) => table.rows.filter(({ cells }) => parseDate(cells[i] ?? null, 'dmy')).length
		);
		const best = dates.indexOf(Math.max(...dates));
		if (dates[best]) fields[best] = 'date';
	}
	return fields;
}

type EpisodeType = (typeof episodeTypes)[number];
function episodeType(header: string): string {
	const known: [RegExp, EpisodeType][] = [
		[/vomit/i, 'vomit'],
		[/diarr/i, 'diarrhea'],
		[/sangu|blood/i, 'blood_in_urine'],
		[/episod/i, 'other']
	];
	return known.find(([pattern]) => pattern.test(header))?.[1] ?? header.slice(0, 60);
}

// "ore 5", "ore 1.30 - pelo" or "07:15 schiuma".
const TIME_FIRST =
	/^(?:(?:ore|alle|at)\s*(\d{1,2})(?:[:.](\d{2}))?|(\d{1,2}):(\d{2}))(?![\d:.])[\s,;–-]*(.*)$/is;

/** One episode with the text as its note, or several when each part starts with a time. */
function parseEpisodes(text: string, type: string): ImportedDay['episodes'] {
	const read = (part: string) => {
		const [, h1, m1, h2, m2, rest] = TIME_FIRST.exec(part) ?? [];
		const time = `${h1 ?? h2}:${m1 ?? m2 ?? '00'}`.padStart(5, '0');
		return TIME.test(time) ? { type, time, notes: rest.trim().slice(0, 1000) || null } : null;
	};
	const parts = text.split(';').flatMap((part) => part.trim() || []);
	const timed = parts.map(read);
	return timed.every((one) => one !== null)
		? timed
		: [read(text) ?? { type, time: null, notes: text.slice(0, 1000) }];
}

const SKIPPED = /[\s,(]+(?:saltat[ao]|non dat[ao]|skipped|missed)\)?$/i;
const UNTIL = /[\s,(]+(?:fino al(?:l['’])?|until)\s*([\d/.-]+)\)?/i;
// Between two times "e" is a word to drop. Elsewhere it can be part of a name, such as "Vitamina E".
const DOSE_TIMES =
	/(?:^|(?<=\d:\d{2})\s+(?:ed?|and)\s+|[\s,(]+)(?:(?:ore|alle|at)\s+)?(\d{1,2}:\d{2})(?!\d)\)?/gi;
const AMOUNT = /[\s,(]+(\d+(?:[.,]\d+)?|\d\/\d)\s*(\p{L}[^\d,;()]*)\)?$/u;

/**
 * Medicines such as "Farmaco A 08:00, 20:00 0,5 ml; Farmaco B, saltata". Only the name is needed.
 * "Farmaco A, fino al 06/01/2027" also says when the treatment is planned to end.
 * Undefined when a part has no name, or is too long to be one.
 */
export function parseDoses(cell: Cell, order: DateOrder = 'dmy'): ImportedDay['doses'] | undefined {
	const parts = cellText(cell)
		.split(/[;+\n]/)
		.map((part) => part.trim())
		.filter((part) => part && !NO.test(part));
	const doses: ImportedDay['doses'] = [];
	for (const part of parts) {
		const [, end] = UNTIL.exec(part) ?? [];
		const until = end ? parseDate(end, order) : undefined;
		if (end && !until) return undefined;
		const rest = part.replace(UNTIL, ' ').trim();
		let name = rest.replace(SKIPPED, '');
		const taken = name === rest;
		const slots = [...name.matchAll(DOSE_TIMES)].map(([, time]) => time.padStart(5, '0'));
		name = name.replace(DOSE_TIMES, ' ').trim();
		const [found, number, unit] = AMOUNT.exec(name) ?? [];
		if (found) name = name.slice(0, -found.length);
		name = name.replace(/\s+/g, ' ').replace(/[\s,:–-]+$/, '');
		if (!/\p{L}/u.test(name) || YES.test(name) || name.length > 80) return undefined;
		if (slots.some((slot) => !TIME.test(slot))) return undefined;
		const [top, bottom] = (number ?? '').split('/');
		const value = number ? Number(top.replace(',', '.')) / Number(bottom ?? 1) : 0;
		const amount = value > 0 && Number.isFinite(value) ? value : null;
		for (const slot of slots.length ? slots : ['']) {
			doses.push({
				name,
				slot,
				amount,
				unit: unit?.trim().slice(0, 30) || null,
				taken,
				...(until && { until })
			});
		}
	}
	return doses;
}

const UNIT_AT_END = /(?<=\S)\s*[([]?\b(?:g|gr|grammi|grams)\b\.?[)\]]?\s*$/i;

const hasContent = (day: ImportedDay) =>
	day.pee !== null ||
	day.poop !== null ||
	day.weight !== null ||
	day.notes.length + day.meals.length + day.episodes.length + day.doses.length > 0;

/** The most that the note of a day can hold. */
const MAX_NOTES = 5000;

/** Turns rows into days. A row with a problem is left out whole, and rows of one day are added up. */
export function toDays(table: Table, fields: ImportField[], order: DateOrder, today: LocalDate) {
	const days = new Map<LocalDate, ImportedDay>();
	const problems: Problem[] = [];
	let used = 0;
	const dateColumn = fields.indexOf('date');

	for (const { row, cells } of table.rows) {
		const found: Problem[] = [];
		const at = (i: number) => cells[i] ?? null;
		const wrong = (i: number, reason: Problem['reason']) =>
			found.push({ row, header: table.headers[i], value: cellText(at(i)).slice(0, 60), reason });

		const date = parseDate(at(dateColumn), order);
		if (!date || date < '1990-01-01') wrong(dateColumn, 'date');
		else if (date > today) wrong(dateColumn, 'future');

		const next: Omit<ImportedDay, 'date'> = {
			pee: null,
			poop: null,
			weight: null,
			notes: [],
			meals: [],
			episodes: [],
			doses: []
		};
		let lastMeal: ImportedDay['meals'][number] | undefined;
		let sawFood = false;
		fields.forEach((field, i) => {
			const cell = at(i);
			const text = cellText(cell);
			const header = table.headers[i];
			if (field === 'pee' || field === 'poop') {
				const count = parseCount(cell);
				if (count === undefined) wrong(i, 'count');
				else next[field] = count;
			} else if (field === 'weight') {
				const weight = parseImportedWeight(cell);
				if (weight === undefined) wrong(i, 'weight');
				else next.weight = weight;
			} else if (field === 'food') {
				sawFood = true;
				const grams = parseNumber(cell, 'g|gr|grammi|grams');
				if (grams !== null) {
					if (grams) wrong(i, 'grams_without_food');
					return;
				}
				const foods = parseFoods(cell);
				next.meals.push(...foods);
				lastMeal = foods.at(-1);
			} else if (field === 'grams' || field === 'food_column') {
				const grams = parseGrams(cell);
				if (grams === undefined) wrong(i, 'grams');
				else if (field === 'food_column') {
					if (grams) next.meals.push({ food: header.replace(UNIT_AT_END, '').slice(0, 80), grams });
				} else if (lastMeal) lastMeal.grams ??= grams;
				else if (grams || !sawFood) wrong(i, 'grams_without_food');
			} else if (field === 'episode' && text) {
				const count = parseCount(cell);
				const type = episodeType(header);
				if (count === undefined) next.episodes.push(...parseEpisodes(text, type));
				else
					for (let n = 0; n < (count ?? 0); n++)
						next.episodes.push({ type, time: null, notes: null });
			} else if (field === 'doses') {
				const doses = parseDoses(cell, order);
				if (doses?.every(({ until }) => !until || !date || until >= date))
					next.doses.push(...doses);
				else wrong(i, 'medicine');
			} else if (field === 'notes' && text) next.notes.push(text);
			else if (field === 'titled_note' && text) next.notes.push(`${header}: ${text}`);
		});

		const noteColumn = fields.findIndex((field) => field === 'notes' || field === 'titled_note');
		const notes = [...((date && days.get(date)?.notes) || []), ...next.notes];
		if (notes.join('\n').length > MAX_NOTES) wrong(noteColumn, 'long_notes');

		if (found.length || !date) {
			problems.push(...found);
			continue;
		}
		used++;
		const day = days.get(date);
		if (!day) {
			days.set(date, { date, ...next });
			continue;
		}
		const sum = (a: number | null, b: number | null) =>
			a === null && b === null ? null : (a ?? 0) + (b ?? 0);
		day.pee = sum(day.pee, next.pee);
		day.poop = sum(day.poop, next.poop);
		day.weight = next.weight ?? day.weight;
		day.notes.push(...next.notes);
		day.meals.push(...next.meals);
		day.episodes.push(...next.episodes);
		day.doses.push(...next.doses);
	}
	return {
		// A row with a date alone, often prepared in advance, says nothing about that day.
		days: [...days.values()].filter(hasContent).sort((a, b) => a.date.localeCompare(b.date)),
		problems,
		mergedRows: used - days.size
	};
}
