import { expect, it } from 'vitest';
import * as c from './charts.js';

it('lists weeks from Monday, cut at the edges of the period', () => {
	expect(c.weeksOf('2027-01-13', '2027-01-26')).toEqual([
		{ start: '2027-01-13', end: '2027-01-17' },
		{ start: '2027-01-18', end: '2027-01-24' },
		{ start: '2027-01-25', end: '2027-01-26' }
	]);
	expect(c.mondayOf('2027-01-17')).toBe('2027-01-11');
	expect(c.daysOf('2027-02-27', '2027-03-02')).toHaveLength(4);
});

it('never counts a missing day as zero', () => {
	expect(c.mean([4, null, 0])).toBe(2);
	expect(c.mean([null, null])).toBeNull();
});

it('averages the days before too, and only with enough of them', () => {
	expect(c.movingAverage([1, 2, 3, 4], 3)).toEqual([2, 3]);
	expect(c.movingAverage([3, null, null, 3, 3, 3], 4)).toEqual([null, null, 3]);
});
