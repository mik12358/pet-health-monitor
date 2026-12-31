import { m } from '#lib/paraglide/messages.js';
import { age, type LocalDate } from '#lib/domain/dates.js';
import type {
	conditionStatuses,
	episodeTypes,
	foodKinds,
	moments,
	severities
} from '#lib/domain/options.js';

type Labels<T extends readonly string[]> = Record<T[number], () => string>;

export const momentLabels: Labels<typeof moments> = {
	morning: m.moment_morning,
	midday: m.moment_midday,
	evening: m.moment_evening,
	snack: m.moment_snack
};
export const kindLabels: Labels<typeof foodKinds> = {
	wet: m.kind_wet,
	dry: m.kind_dry,
	treat: m.kind_treat,
	other: m.kind_other
};
export const severityLabels: Labels<typeof severities> = {
	mild: m.severity_mild,
	moderate: m.severity_moderate,
	severe: m.severity_severe
};
export const statusLabels: Labels<typeof conditionStatuses> = {
	active: m.status_active,
	remission: m.status_remission,
	resolved: m.status_resolved
};
export const episodeLabels: Labels<typeof episodeTypes> = {
	vomit: m.episode_vomit,
	diarrhea: m.episode_diarrhea,
	blood_in_urine: m.episode_blood_in_urine,
	other: m.episode_other
};

/** The label of a known value, or the text itself when a person wrote it. */
export function labelOf(labels: Record<string, () => string>, value: string | null): string {
	return value ? (labels[value]?.() ?? value) : '';
}

export function ageLabel(birth: LocalDate, today: LocalDate): string {
	const { years, months } = age(birth, today);
	if (years === 1) return m.age_year();
	return years ? m.age_years({ years }) : m.age_months({ months });
}
