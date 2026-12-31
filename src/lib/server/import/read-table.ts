import Papa from 'papaparse';
import readExcel from 'read-excel-file/node';
import { cellText, parseDate, type Cell, type Table } from '#lib/domain/import.js';

export const MAX_FILE_BYTES = 10 * 1024 * 1024;
const MAX_UNPACKED_BYTES = 150 * 1024 * 1024;
const MAX_ROWS = 20_000;
const MAX_COLUMNS = 60;

export type FileProblem = 'too_big' | 'old_excel' | 'unreadable' | 'empty';

/** Reads the tables of an Excel or CSV file. What it is follows from its content, not its name. */
export async function readTables(bytes: Uint8Array): Promise<Table[] | FileProblem> {
	if (bytes.length > MAX_FILE_BYTES) return 'too_big';
	const starts = (...first: number[]) => first.every((byte, i) => bytes[i] === byte);
	if (starts(0xd0, 0xcf, 0x11, 0xe0)) return 'old_excel';

	let sheets: { name: string; rows: Cell[][] }[];
	if (starts(0x50, 0x4b)) {
		if (unpackedSize(bytes) > MAX_UNPACKED_BYTES) return 'too_big';
		try {
			const found = await readExcel(Buffer.from(bytes));
			sheets = found.map(({ sheet, data }) => ({ name: sheet, rows: data }));
		} catch {
			return 'unreadable';
		}
	} else {
		const text = decode(bytes);
		if (text === null) return 'unreadable';
		const { data } = Papa.parse<string[]>(text, { delimiter: delimiterOf(text) });
		sheets = [{ name: '', rows: data }];
	}
	if (sheets.some(({ rows }) => rows.length > MAX_ROWS)) return 'too_big';
	const tables = sheets.map(toTable).filter((table) => table !== null);
	return tables.length ? tables : 'empty';
}

/** What a zip file says that it unpacks to, from the list at its end. */
function unpackedSize(bytes: Uint8Array) {
	const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
	let total = 0;
	for (let i = 0; i + 46 <= bytes.length; i++) {
		if (view.getUint32(i, true) === 0x02014b50) total += view.getUint32(i + 24, true);
	}
	return total;
}

/** Excel saves CSV files in UTF-8, UTF-16 or the older Windows alphabet. */
function decode(bytes: Uint8Array): string | null {
	if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes);
	if (bytes.includes(0)) return null;
	try {
		return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
	} catch {
		return new TextDecoder('windows-1252').decode(bytes);
	}
}

/** The separator used most in the first line that has one, below any title. A guess over all lines trips on decimal commas. */
function delimiterOf(text: string) {
	const line = text.split(/\r?\n/).find((one) => /[;\t,|]/.test(one)) ?? '';
	const count = (separator: string) => line.split(separator).length;
	return [';', '\t', ',', '|'].reduce((best, one) => (count(one) > count(best) ? one : best));
}

function toTable({ name, rows }: { name: string; rows: Cell[][] }): Table | null {
	const filled = rows
		.map((cells, i) => ({ row: i + 1, cells: cells.slice(0, MAX_COLUMNS) }))
		.filter(({ cells }) => cells.some((cell) => cellText(cell)));
	// Titles above the table fill one cell only.
	const start = Math.max(
		0,
		filled.findIndex(({ cells }) => cells.filter((cell) => cellText(cell)).length > 1)
	);
	const body = filled.slice(start);
	if (!body.length) return null;
	const hasHeaders = !body[0].cells.some((cell) => parseDate(cell, 'dmy'));
	const width = Math.max(...body.map(({ cells }) => cells.length));
	const headers = Array.from({ length: width }, (_, i) => {
		const title = hasHeaders ? cellText(body[0].cells[i] ?? null) : '';
		return title.replace(/\s+/g, ' ') || `#${i + 1}`;
	});
	const data = hasHeaders ? body.slice(1) : body;
	return data.length ? { name, headers, rows: data } : null;
}
