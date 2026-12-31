import { describe, expect, it } from 'vitest';
import { daysBetween, plannedTimes, progress, scheduleOn } from './cycle.js';

const cycle = { startDate: '2027-01-10', endDate: '2027-01-19' };
const schedule = { validFrom: '2027-01-10', dose: 1, times: ['08:00', '20:00'], everyDays: 1 };

describe('progress', () => {
	it('counts the first and the last day', () => {
		expect(progress(cycle, '2027-01-13')).toEqual({ phase: 'active', day: 4, total: 10, left: 6 });
		expect(progress(cycle, '2027-01-19')).toMatchObject({ phase: 'active', day: 10, left: 0 });
	});
	it('knows what comes before and after', () => {
		expect(progress(cycle, '2027-01-09').phase).toBe('upcoming');
		expect(progress(cycle, '2027-01-20').phase).toBe('finished');
	});
	it('has no countdown without an end', () => {
		expect(progress({ ...cycle, endDate: null }, '2028-01-10')).toMatchObject({
			phase: 'active',
			total: null,
			left: null
		});
	});
});

it('is not affected by clock changes or leap years', () => {
	expect(daysBetween('2027-03-27', '2027-03-29')).toBe(2);
	expect(daysBetween('2028-02-28', '2028-03-01')).toBe(2);
});

describe('plannedTimes', () => {
	it('follows the interval from the first day, only inside the cycle', () => {
		const everyOther = { ...schedule, everyDays: 2 };
		expect(plannedTimes(cycle, everyOther, '2027-01-10')).toHaveLength(2);
		expect(plannedTimes(cycle, everyOther, '2027-01-11')).toEqual([]);
		expect(plannedTimes(cycle, everyOther, '2027-01-12')).toHaveLength(2);
		expect(plannedTimes(cycle, schedule, '2027-01-20')).toEqual([]);
		expect(plannedTimes(cycle, schedule, '2027-01-09')).toEqual([]);
	});
});

it('uses the version of the day, or the first for earlier days', () => {
	const next = { ...schedule, validFrom: '2027-01-14', dose: 2 };
	expect(scheduleOn([schedule, next], '2027-01-13').dose).toBe(1);
	expect(scheduleOn([schedule, next], '2027-01-14').dose).toBe(2);
	expect(scheduleOn([schedule, next], '2027-01-01').dose).toBe(1);
});
