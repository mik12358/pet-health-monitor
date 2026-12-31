import { localDate } from '#lib/domain/dates.js';

const EVERY_MS = 30_000;

/** Tells when a new day starts, also for a page that was left open or asleep overnight. */
export function watchDay(timeZone: string, onchange: (today: string) => void) {
	const now = () => localDate(new Date(), timeZone);
	let current = now();
	const check = () => {
		if (now() === current) return;
		current = now();
		onchange(current);
	};
	const timer = setInterval(check, EVERY_MS);
	document.addEventListener('visibilitychange', check);
	return () => {
		clearInterval(timer);
		document.removeEventListener('visibilitychange', check);
	};
}
