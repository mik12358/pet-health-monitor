export const moments = ['morning', 'midday', 'evening', 'snack'] as const;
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
