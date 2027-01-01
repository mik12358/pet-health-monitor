/** Times of day of the first versions. Meals recorded with one keep it, new ones have a time. */
export const moments = ['morning', 'midday', 'evening', 'snack'] as const;
export const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

const usual: Record<string, string> = {
	morning: '08:00',
	midday: '13:00',
	snack: '16:00',
	evening: '20:00'
};
/** Meals through the day, and those without a time at the end. Others stay in the order they had. */
export function byTime<T extends { moment: string | null }>(meals: T[]): T[] {
	const at = ({ moment }: T) => (moment ? (usual[moment] ?? moment) : '99');
	return meals.toSorted((a, b) => at(a).localeCompare(at(b)));
}
export const foodKinds = ['wet', 'dry', 'treat', 'other'] as const;
export const severities = ['mild', 'moderate', 'severe'] as const;
export const episodeTypes = ['vomit', 'diarrhea', 'blood_in_urine', 'other'] as const;
export const conditionStatuses = ['active', 'remission', 'resolved'] as const;
export const sexes = ['female', 'male'] as const;

export type Counter = 'pee' | 'poop';
export type CounterAction = 'add' | 'remove' | 'none';

/** Null means "not recorded". Removing at zero goes back to it, "none" records a zero. */
export function applyCount(count: number | null, action: CounterAction): number | null {
	if (action === 'add') return (count ?? 0) + 1;
	if (action === 'none') return 0;
	return count ? count - 1 : null;
}

/** How a medicine appears in "Today": already selected, to confirm each time, or only when needed. */
export const todayModes = ['selected', 'to_confirm', 'as_needed'] as const;
export type TodayMode = (typeof todayModes)[number];
