import { expect, it } from 'vitest';
import writeExcel from 'write-excel-file/node';
import { readTables } from './read-table.js';

const bytes = (text: string) => new TextEncoder().encode(text);

it('reads an Italian CSV with semicolons and decimal commas', async () => {
	const tables = await readTables(
		bytes('\ufeffData;Peso;Note\r\n13/01/2027;4,15;"a; b"\r\n\r\n;;\r\n')
	);
	expect(tables).toEqual([
		{
			name: '',
			headers: ['Data', 'Peso', 'Note'],
			rows: [{ row: 2, cells: ['13/01/2027', '4,15', 'a; b'] }]
		}
	]);
});

it('reads the older Windows alphabet', async () => {
	const file = Uint8Array.from([...bytes('Data;Pip'), 0xec, ...bytes('\n13/01/2027;3')]);
	expect(await readTables(file)).toMatchObject([{ headers: ['Data', 'Pipì'] }]);
});

it('reads Excel dates and numbers, below a title', async () => {
	const file = await writeExcel([
		[{ value: 'Diario di Micia' }],
		[{ value: 'Data' }, { value: 'Pipì' }],
		[
			{ value: new Date(Date.UTC(2027, 0, 13)), type: Date, format: 'dd/mm/yyyy' },
			{ value: 3, type: Number }
		]
	]).toBuffer();
	expect(await readTables(file)).toMatchObject([
		{ headers: ['Data', 'Pipì'], rows: [{ row: 3, cells: [new Date('2027-01-13T00:00:00Z'), 3] }] }
	]);
});

it('names columns that have no title', async () => {
	expect(await readTables(bytes('13/01/2027,3\n14/01/2027,2'))).toMatchObject([
		{ headers: ['#1', '#2'], rows: [{ row: 1 }, { row: 2 }] }
	]);
});

it('refuses what it cannot read', async () => {
	expect(await readTables(Uint8Array.from([0xd0, 0xcf, 0x11, 0xe0, 1]))).toBe('old_excel');
	expect(await readTables(bytes('PK not really a zip'))).toBe('unreadable');
	expect(await readTables(Uint8Array.from([1, 0, 2]))).toBe('unreadable');
	expect(await readTables(bytes('\n\n'))).toBe('empty');
	expect(await readTables(new Uint8Array(11 * 1024 * 1024))).toBe('too_big');
});

it('finds the separator of a CSV below a title', async () => {
	expect(await readTables(bytes('Diario del gatto\nData;Peso\n13/01/2027;4,15'))).toMatchObject([
		{ headers: ['Data', 'Peso'], rows: [{ row: 3, cells: ['13/01/2027', '4,15'] }] }
	]);
});
