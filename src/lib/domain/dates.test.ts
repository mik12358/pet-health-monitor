import { describe, expect, it } from 'vitest';
import { addDays, age, formatDate, isLocalDate, localDate } from './dates.js';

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

it('accepts only real dates', () => {
	expect(['2028-02-29', '2027-02-29', '2027-2-1', '2027-13-01', ''].map(isLocalDate)).toEqual([
		true,
		false,
		false,
		false,
		false
	]);
});

it('adds days across months and clock changes', () => {
	expect(addDays('2027-01-01', -1)).toBe('2026-12-31');
	expect(addDays('2027-03-27', 2)).toBe('2027-03-29');
});

it.each([
	['2016-05-02', '2027-05-01', { years: 10, months: 11 }],
	['2016-05-02', '2027-05-02', { years: 11, months: 0 }],
	['2026-10-15', '2027-01-14', { years: 0, months: 2 }]
])('a cat born on %s is, on %s, %o old', (birth, today, expected) => {
	expect(age(birth, today)).toEqual(expected);
});
