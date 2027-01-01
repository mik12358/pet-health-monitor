import { perLocale } from './per-locale.js';

const kilograms = perLocale(
	(locale) => new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 3 })
);

/** Reads kilograms typed with a comma or a point, and returns grams. Null when it makes no sense. */
export function parseWeight(text: string): number | null {
	const clean = text.trim().replace(',', '.');
	if (!/^\d+(\.\d+)?$/.test(clean)) return null;
	const grams = Math.round(Number(clean) * 1000);
	return grams >= 50 && grams <= 30_000 ? grams : null;
}

export const formatWeight = (grams: number, locale: string) =>
	kilograms(locale).format(grams / 1000);
