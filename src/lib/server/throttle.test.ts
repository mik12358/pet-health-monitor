import { expect, it } from 'vitest';
import { Throttle } from './throttle.js';

it('blocks one key after too many failures, and only for a while', () => {
	let now = 0;
	const throttle = new Throttle(3, 1000, () => now);
	for (let i = 0; i < 2; i++) throttle.fail('a');
	expect(throttle.isBlocked('a')).toBe(false);
	throttle.fail('a');
	expect(throttle.isBlocked('a')).toBe(true);
	expect(throttle.isBlocked('b')).toBe(false);
	now = 1001;
	expect(throttle.isBlocked('a')).toBe(false);
	throttle.fail('a');
	expect(throttle.isBlocked('a')).toBe(false);
});
