import { expect, it } from 'vitest';
import { formatWeight, parseWeight } from './weight.js';

it.each([
	['4,2', 4200],
	['4.205', 4205],
	[' 4 ', 4000],
	['0', null],
	['42', null], // probably 4,2 without the comma
	['4200', null],
	['1.234,5', null],
	['abc', null],
	['-4', null]
])('reads %s as %s grams', (text, grams) => expect(parseWeight(text)).toBe(grams));

it('writes the weight as people do', () => {
	expect(formatWeight(4200, 'it')).toBe('4,20');
	expect(formatWeight(4205, 'en')).toBe('4.205');
});
