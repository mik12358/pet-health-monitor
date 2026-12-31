import { describe, expect, it } from 'vitest';
import { formatDate, localDate } from './dates.js';

describe('localDate', () => {
	it.each([
		['2026-12-31T22:50:00Z', '2026-12-31'], // 23:50 in Rome
		['2026-12-31T23:10:00Z', '2027-01-01'], // 00:10 in Rome
		['2027-03-28T00:30:00Z', '2027-03-28'], // before the clocks go forward
		['2027-03-28T22:30:00Z', '2027-03-29'], // after: Rome is two hours ahead
		['2027-10-31T22:30:00Z', '2027-10-31'] // after the clocks go back
	])('puts %s on %s in Rome', (instant, expected) => {
		expect(localDate(new Date(instant), 'Europe/Rome')).toBe(expected);
	});
});

describe('formatDate', () => {
	it('uses the language of the interface', () => {
		expect(formatDate('2026-12-31', 'it')).toBe('giovedì 31 dicembre');
		expect(formatDate('2026-12-31', 'en')).toBe('Thursday, December 31');
	});
});
