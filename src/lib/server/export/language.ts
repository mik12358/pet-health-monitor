import { getServerAsyncLocalStorage, type Locale } from '#lib/paraglide/runtime.js';

/** Runs `write` with its texts in `language`, whatever the language of the page. */
export function inLanguage<T>(language: Locale, write: () => T): T {
	const storage = getServerAsyncLocalStorage();
	if (!storage) return write();
	return storage.run({ ...storage.getStore(), locale: language }, write) as T;
}
