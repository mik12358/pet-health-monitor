import { m } from '#lib/paraglide/messages.js';
import { age, type LocalDate } from '#lib/domain/dates.js';
import type { progress } from '#lib/domain/cycle.js';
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

export const medicationLabels = { medicine: m.kind_medicine, supplement: m.kind_supplement };

/** Where a treatment is, such as "Giorno 4 di 10, mancano 6 giorni". */
export function progressLabel({ phase, day, total, left }: ReturnType<typeof progress>): string {
	if (phase === 'upcoming') {
		return day === 0 ? m.cycle_starts_tomorrow() : m.cycle_starts_in({ days: 1 - day });
	}
	if (phase === 'finished') return m.treatment_finished();
	if (total === null || left === null) return m.cycle_ongoing({ day });
	const rest =
		left === 0
			? m.cycle_last()
			: left === 1
				? m.cycle_one_left()
				: m.cycle_days_left({ days: left });
	return `${m.cycle_day({ day, total })}, ${rest}`;
}

export function doseLabel(dose: number, unit: string, locale: string): string {
	return `${new Intl.NumberFormat(locale, { maximumFractionDigits: 3 }).format(dose)} ${unit}`;
}
