import { describe, expect, it } from 'vitest';
import * as i from './import.js';

const TODAY = '2027-01-31';
const table = (headers: string[], ...rows: i.Cell[][]): i.Table => ({
	name: '',
	headers,
	rows: rows.map((cells, n) => ({ row: n + 2, cells }))
});
const read = (t: i.Table, order: i.DateOrder = 'dmy') =>
	i.toDays(t, i.guessFields(t), order, TODAY);

describe('dates', () => {
	it.each([
		['13/01/2027', '2027-01-13'],
		['3.1.27', '2027-01-03'],
		['2027-01-13', '2027-01-13'],
		['13/01/2027 08:30', '2027-01-13'],
		['mercoledì 13 gennaio 2027', '2027-01-13'],
		['5 May 2026', '2026-05-05'],
		[new Date('2027-01-13T00:00:00Z'), '2027-01-13'],
		[new Date('2027-01-12T23:59:59.999Z'), '2027-01-13'],
		['31/02/2027', null],
		['13/01', null],
		['ieri', null],
		[45000, null]
	])('%s', (cell, date) => expect(i.parseDate(cell, 'dmy')).toBe(date));

	it('puts the month first only when nothing else fits', () => {
		expect(i.detectDateOrder(['01/02/2027', '13/02/2027'])).toBe('dmy');
		expect(i.detectDateOrder(['01/02/2027', '01/13/2027'])).toBe('mdy');
		expect(i.detectDateOrder(['01/02/2027'])).toBe('dmy');
	});
});

it.each([
	['4,15', 4150],
	[4.15, 4150],
	['4.15 kg', 4150],
	['4.150 g', 4150],
	[4150, 4150],
	['', null],
	['n.r.', null],
	[35, undefined],
	['tanto', undefined]
])('weight %s', (cell, grams) => expect(i.parseImportedWeight(cell)).toBe(grams));

it.each([
	[3, 3],
	['2', 2],
	['x', 1],
	['no', 0],
	[0, 0],
	['-', null],
	[null, null],
	['tante', undefined],
	[2.5, undefined]
])('count %s', (cell, count) => expect(i.parseCount(cell)).toBe(count));

it('reads several foods in a cell', () => {
	expect(i.parseFoods('Umido renal 80 g; Crocchette (30) + Snack')).toEqual([
		{ food: 'Umido renal', grams: 80 },
		{ food: 'Crocchette', grams: 30 },
		{ food: 'Snack', grams: null }
	]);
});

it('reads the other ways to write foods', () => {
	const read = (text: string) => i.parseFoods(text).map(({ food, grams }) => [food, grams]);
	expect(read('80g umido, 30 g di crocchette')).toEqual([
		['umido', 80],
		['crocchette', 30]
	]);
	expect(read('Umido 80,5 g,secco 20')).toEqual([
		['Umido', 80.5],
		['secco', 20]
	]);
	expect(read('Umido pollo, tacchino 85')).toEqual([['Umido pollo, tacchino', 85]]);
	expect(read('no')).toEqual([]);
});

it('reads the medicines that were given', () => {
	const read = (text: string) =>
		i
			.parseDoses(text)
			?.map(({ name, slot, amount, unit, taken }) => [name, slot, amount, unit, taken]);
	expect(read('Farmaco A; Farmaco B 08:00, 20:00 0,5 ml')).toEqual([
		['Farmaco A', '', null, null, true],
		['Farmaco B', '08:00', 0.5, 'ml', true],
		['Farmaco B', '20:00', 0.5, 'ml', true]
	]);
	expect(read('Farmaco A 1/2 compressa ore 9:30')).toEqual([
		['Farmaco A', '09:30', 0.5, 'compressa', true]
	]);
	expect(read('Omega 3; Farmaco A 08:00, saltata')).toEqual([
		['Omega 3', '', null, null, true],
		['Farmaco A', '08:00', null, null, false]
	]);
	expect(read('no')).toEqual([]);
	expect(i.parseDoses('Farmaco A 08:30, fino al 06/01/2027')).toEqual([
		{
			name: 'Farmaco A',
			slot: '08:30',
			amount: null,
			unit: null,
			taken: true,
			until: '2027-01-06'
		}
	]);
	expect(read('Farmaco A fino al 99/01/2027')).toBeUndefined();
	expect(read('x')).toBeUndefined();
	expect(read('08:00')).toBeUndefined();
	const t = table(['Data', 'Medicine', 'Farmaci e integratori'], ['13/01/2027', 'A', 'B']);
	expect(i.guessFields(t)).toEqual(['date', 'doses', 'titled_note']);
});

describe('columns', () => {
	it('that describe something in words become notes, instead of wrong numbers', () => {
		const t = table(
			['Data', 'Consistenza feci', 'Cacche', 'Peso cibo', 'Peso', 'Nota'],
			['13/01/2027', 'morbida', 2, 80, '4,2', 'ok']
		);
		expect(i.guessFields(t)).toEqual(['date', 'titled_note', 'poop', 'grams', 'weight', 'notes']);
	});
	it('are recognised in Italian and English', () => {
		const t = table([
			'Data',
			'Pipì',
			'Cacche',
			'Peso (kg)',
			'Cibo',
			'Grammi',
			'Vomito',
			'Note',
			'Colore'
		]);
		expect(i.guessFields(t)).toEqual([
			'date',
			'pee',
			'poop',
			'weight',
			'food',
			'grams',
			'episode',
			'notes',
			'ignore'
		]);
		expect(i.guessFields(table(['Date', 'Blood in urine', 'Pee', 'Weight']))).toEqual([
			'date',
			'episode',
			'pee',
			'weight'
		]);
	});
	it('named after a food hold its grams, and medicines become notes', () => {
		const t = table(
			['Data', 'Umido (g)', 'Secco', 'Farmaci'],
			['13/01/2027', 80, 'renal 30 g', 'Antibiotico']
		);
		expect(i.guessFields(t)).toEqual(['date', 'food_column', 'food', 'titled_note']);
		expect(read(t).days[0]).toMatchObject({
			meals: [
				{ food: 'Umido', grams: 80 },
				{ food: 'renal', grams: 30 }
			],
			notes: ['Farmaci: Antibiotico']
		});
	});
	it('follow the choice of the last import, and find dates by content', () => {
		const t = table(['A', 'Colore'], ['13/01/2027', 'rosso']);
		expect(i.guessFields(t, { Colore: 'titled_note' })).toEqual(['date', 'titled_note']);
	});
});

describe('days', () => {
	it('keep zero apart from not recorded', () => {
		const { days } = read(table(['Data', 'Pipì', 'Cacche'], ['13/01/2027', 0, null]));
		expect(days[0]).toMatchObject({ date: '2027-01-13', pee: 0, poop: null });
	});
	it('add up rows of the same day', () => {
		const t = table(
			['Data', 'Pipì', 'Cibo', 'Grammi', 'Vomito', 'Note'],
			['13/01/2027', 1, 'Umido', 80, null, 'a'],
			['13/01/2027', 2, 'Secco', 20, 'schiuma', 'b']
		);
		const { days, mergedRows } = read(t);
		expect(mergedRows).toBe(1);
		expect(days).toEqual([
			{
				date: '2027-01-13',
				pee: 3,
				poop: null,
				weight: null,
				notes: ['a', 'b'],
				meals: [
					{ food: 'Umido', grams: 80 },
					{ food: 'Secco', grams: 20 }
				],
				episodes: [{ type: 'vomit', time: null, notes: 'schiuma' }],
				doses: []
			}
		]);
	});
	it('read the time of an episode when it comes first', () => {
		const episodes = (cell: string | number) =>
			read(table(['Data', 'Vomito'], ['13/01/2027', cell])).days[0].episodes.map((one) => [
				one.time,
				one.notes
			]);
		expect(episodes('ore 05:00 - pelo')).toEqual([['05:00', 'pelo']]);
		expect(episodes('ore 5')).toEqual([['05:00', null]]);
		expect(episodes('Ore 1.30, cibo; 7:15')).toEqual([
			['01:30', 'cibo'],
			['07:15', null]
		]);
		expect(episodes('ore 5; schiuma; pelo')).toEqual([['05:00', 'schiuma; pelo']]);
		expect(episodes('ore 45 dopo')).toEqual([[null, 'ore 45 dopo']]);
		expect(episodes('2 volte: pelo')).toEqual([[null, '2 volte: pelo']]);
		expect(episodes(2)).toEqual([
			[null, null],
			[null, null]
		]);
	});
	it('never lose grams that have no food', () => {
		const t = table(
			['Data', 'Cibo', 'Grammi'],
			['13/01/2027', null, 80],
			['12/01/2027', 80, null],
			['11/01/2027', null, null],
			['10/01/2027', 0, 0]
		);
		const { days, problems } = read(t);
		expect(problems.map((p) => [p.row, p.reason])).toEqual([
			[2, 'grams_without_food'],
			[3, 'grams_without_food']
		]);
		expect(days).toEqual([]);
	});
	it('leave out notes that are too long, also when rows are added up', () => {
		const long = 'a'.repeat(3000);
		const t = table(['Data', 'Note'], ['13/01/2027', long], ['13/01/2027', long]);
		const { days, problems } = read(t);
		expect(days[0].notes).toEqual([long]);
		expect(problems.map((p) => [p.row, p.reason])).toEqual([[3, 'long_notes']]);
	});
	it('leave out rows with problems and say where they are', () => {
		const t = table(
			['Data', 'Pipì', 'Peso'],
			['13/01/2027', 'boh', '900'],
			['01/02/2027', 1, null],
			['', 1, null],
			['14/01/2027', 1, 4]
		);
		const { days, problems } = read(t);
		expect(days.map((d) => d.date)).toEqual(['2027-01-14']);
		expect(problems.map((p) => [p.row, p.reason])).toEqual([
			[2, 'count'],
			[3, 'future'],
			[4, 'date']
		]);
	});
});

it('reads what people also write in a diary', () => {
	const doses = (text: string) => i.parseDoses(text)?.map((d) => [d.name, d.slot, d.amount]);
	expect(doses('A 8:00 e 20:00 1/2 cp')).toEqual([
		['A', '08:00', 0.5],
		['A', '20:00', 0.5]
	]);
	expect(doses('Vitamina E 08:00')).toEqual([['Vitamina E', '08:00', null]]);
	expect(i.parseDate('1° gennaio 2027', 'dmy')).toBe('2027-01-01');
	expect(i.parseImportedWeight('495 kg')).toBeUndefined();
});
