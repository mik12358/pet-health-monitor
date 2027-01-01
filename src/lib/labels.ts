import { m } from '#lib/paraglide/messages.js';
import { age, type LocalDate } from '#lib/domain/dates.js';
import { perLocale } from '#lib/domain/per-locale.js';
import type { ImportField, Problem } from '#lib/domain/import.js';
import type { progress } from '#lib/domain/cycle.js';
import type {
	conditionStatuses,
	episodeTypes,
	foodKinds,
	moments,
	severities,
	todayModes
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

/** The known type that has this name in the current language, or the name itself. */
export function episodeTypeOf(name: string): string {
	const known = Object.entries(episodeLabels).find(
		([, label]) => label().toLowerCase() === name.toLowerCase()
	);
	return known?.[0] ?? name;
}

export function ageLabel(birth: LocalDate, today: LocalDate): string {
	const { years, months } = age(birth, today);
	if (years === 1) return m.age_year();
	return years ? m.age_years({ years }) : m.age_months({ months });
}

export const medicationLabels = { medicine: m.kind_medicine, supplement: m.kind_supplement };

export const todayModeLabels: Labels<typeof todayModes> = {
	selected: m.medicine_selected,
	to_confirm: m.medicine_to_confirm,
	as_needed: m.medicine_as_needed
};
export const todayModeTexts: Labels<typeof todayModes> = {
	selected: m.medicine_selected_text,
	to_confirm: m.medicine_to_confirm_text,
	as_needed: m.medicine_as_needed_text
};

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

// Without a thousands separator, which a person or the import could take for a decimal one.
const doseNumber = perLocale(
	(locale) => new Intl.NumberFormat(locale, { maximumFractionDigits: 3, useGrouping: false })
);

/** A dose of 0 and an empty time mean that an imported diary did not say them. */
export function doseLabel(dose: number, unit: string, locale: string): string {
	if (!dose) return m.dose_unstated();
	return `${doseNumber(locale).format(dose)} ${unit}`;
}

export function planLabel(times: string[], dose: number, unit: string, locale: string): string {
	const time = times.filter(Boolean).join(', ');
	if (!time && !dose) return m.time_and_dose_unstated();
	return `${time || m.time_unstated()}, ${doseLabel(dose, unit, locale)}`;
}

export const fieldLabels: Record<ImportField, () => string> = {
	ignore: m.field_ignore,
	date: m.field_date,
	pee: m.field_pee,
	poop: m.field_poop,
	weight: m.field_weight,
	food: m.field_food,
	grams: m.field_grams,
	food_column: m.field_food_column,
	episode: m.field_episode,
	notes: m.field_notes,
	titled_note: m.field_titled_note,
	doses: m.field_doses
};
export const problemLabels: Record<Problem['reason'], () => string> = {
	date: m.import_problem_date,
	future: m.import_problem_future,
	count: m.import_problem_count,
	weight: m.import_problem_weight,
	grams: m.import_problem_grams,
	grams_without_food: m.import_problem_grams_without_food,
	long_notes: m.import_problem_long_notes,
	medicine: m.import_problem_medicine
};
