/** Blocks a key for a while after too many failures. Kept in memory: a restart clears it. */
export class Throttle {
	#failures = new Map<string, { count: number; until: number }>();

	constructor(
		private readonly limit: number,
		private readonly windowMs: number,
		private readonly now: () => number = Date.now
	) {}

	isBlocked(key: string) {
		const entry = this.#failures.get(key);
		return entry !== undefined && entry.until > this.now() && entry.count >= this.limit;
	}

	fail(key: string) {
		const now = this.now();
		for (const [k, entry] of this.#failures) if (entry.until <= now) this.#failures.delete(k);
		const count = (this.#failures.get(key)?.count ?? 0) + 1;
		this.#failures.set(key, { count, until: now + this.windowMs });
	}

	clear(key: string) {
		this.#failures.delete(key);
	}
}
