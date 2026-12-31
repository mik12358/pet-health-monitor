import type { LocalDate } from './dates.js';

export type Schedule = { validFrom: LocalDate; dose: number; times: string[]; everyDays: number };
type Period = { startDate: LocalDate; endDate: LocalDate | null };

/** Whole days from one date to another. Uses UTC, so clock changes do not matter. */
export function daysBetween(from: LocalDate, to: LocalDate): number {
	return (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000;
}

/** Where a treatment is on `date`. Both the first and the last day are part of it. */
export function progress({ startDate, endDate }: Period, date: LocalDate) {
	const day = daysBetween(startDate, date) + 1;
	return {
		phase: day < 1 ? 'upcoming' : endDate && date > endDate ? 'finished' : 'active',
		day,
		total: endDate ? daysBetween(startDate, endDate) + 1 : null,
		left: endDate ? daysBetween(date, endDate) : null
	} as const;
}

/** The version in force on `date`. `schedules` go from the oldest to the newest. */
export function scheduleOn<T extends Schedule>(schedules: T[], date: LocalDate): T {
	return schedules.findLast((schedule) => schedule.validFrom <= date) ?? schedules[0];
}

/** The planned times on `date`, none when no dose is due. */
export function plannedTimes(period: Period, schedule: Schedule, date: LocalDate): string[] {
	const { phase, day } = progress(period, date);
	return phase === 'active' && (day - 1) % schedule.everyDays === 0 ? schedule.times : [];
}
