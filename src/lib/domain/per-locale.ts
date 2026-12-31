/**
 * Keeps one formatter for each language. Making one takes far longer than using it, and a page or a
 * report writes hundreds of dates and numbers.
 */
export function perLocale<T>(make: (locale: string) => T): (locale: string) => T {
	const made = new Map<string, T>();
	return (locale) => {
		const known = made.get(locale);
		if (known) return known;
		const formatter = make(locale);
		made.set(locale, formatter);
		return formatter;
	};
}
