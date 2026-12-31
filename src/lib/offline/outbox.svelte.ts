import { resolve } from '$app/paths';
import { applyRecord, errorOf, type DayRecord } from '../domain/records.js';
import { problemOf } from '../fields.js';
import type { Day } from '../server/services/days.js';
import { rememberDay } from './snapshot.js';

// Each record has its own key, so that two open tabs never overwrite each other's.
const PREFIX = 'record:';
const TIMEOUT_MS = 10_000;

// Only the last value counts for these, so an older one that has not left yet is dropped.
const REPLACED = ['freeNote', 'weight'];

let last = 0;
/** Ids sort in the order they were made. randomUUID does not exist over plain HTTP. */
function newId() {
	last = Math.max(Date.now(), last + 1);
	const random = Array.from(crypto.getRandomValues(new Uint8Array(8)), (byte) =>
		byte.toString(16).padStart(2, '0')
	);
	return `${last.toString().padStart(15, '0')}-${random.join('')}`;
}

function store(record: DayRecord) {
	try {
		localStorage.setItem(PREFIX + record.id, JSON.stringify(record));
	} catch {
		// It still waits in memory while the page is open.
	}
}

function readRecord(key: string) {
	try {
		return JSON.parse(localStorage.getItem(key) ?? 'null') as DayRecord | null;
	} catch {
		return null;
	}
}

/** What was recorded on this device and has not reached the server yet. */
class Outbox {
	records = $state.raw<DayRecord[]>([]);
	/** Why the records are waiting, if they are. */
	trouble = $state<'offline' | 'signed-out' | 'server'>();
	/** What the server said about a record that it can't accept. */
	refused = $state<string>();
	/** Called with each day that comes back from the server. */
	onSaved: ((day: Day) => void) | undefined;
	#sending: Promise<void> | undefined;
	#current: DayRecord | undefined;

	/** Finds the records left from an earlier visit. */
	load() {
		const known = new Set(this.records.map(({ id }) => id));
		const found = Object.keys(localStorage)
			.filter((key) => key.startsWith(PREFIX) && !known.has(key.slice(PREFIX.length)))
			.map(readRecord)
			.filter((record) => record !== null);
		this.records = [...this.records, ...found].sort((a, b) => (a.id < b.id ? -1 : 1));
		// New ids come after these, even if the clock of the device was moved back.
		last = Math.max(last, Number.parseInt(this.records.at(-1)?.id ?? '0', 10));
	}

	/** Shows and stores a change at once, then sends it. Returns what is wrong with it, if anything. */
	add(change: Omit<DayRecord, 'id'>) {
		const error = errorOf(change);
		if (error) return problemOf(error);
		const record = { ...change, id: newId() };
		store(record);
		const old = this.records.filter(
			(one) =>
				one !== this.#current &&
				REPLACED.includes(one.action) &&
				one.action === record.action &&
				one.date === record.date
		);
		for (const one of old) this.#remove(one);
		this.records = [...this.records, record];
		void this.send();
	}

	/** The day with everything that is still waiting. */
	apply(day: Day): Day {
		return this.records.filter(({ date }) => date === day.date).reduce(applyRecord, day);
	}

	/** Sends the records one at a time, in order. */
	send(): Promise<void> {
		this.#sending ??= this.#sendAll().finally(() => (this.#sending = undefined));
		return this.#sending;
	}

	#remove(record: DayRecord) {
		localStorage.removeItem(PREFIX + record.id);
		this.records = this.records.filter((one) => one !== record);
	}

	async #sendAll() {
		// Records that the server can't take now. They stay for the next time, without holding the rest.
		const later: DayRecord[] = [];
		try {
			for (;;) {
				const record = this.records.find((one) => !later.includes(one));
				if (!record) break;
				this.#current = record;
				const response = await fetch(resolve('/api/record'), {
					method: 'POST',
					headers: { 'content-type': 'application/json' },
					body: JSON.stringify(record),
					signal: AbortSignal.timeout(TIMEOUT_MS)
				});
				if (response.status === 401) {
					this.trouble = 'signed-out';
					return;
				}
				// 425: a day that has not started yet for the server, whose clock is a little behind.
				if (response.status === 500 || response.status === 425) {
					later.push(record);
					continue;
				}
				if (!response.ok && response.status !== 400) throw new Error(String(response.status));
				const { day, message } = (await response.json()) as { day?: Day; message?: string };
				if (message) this.refused = message;
				this.#remove(record);
				if (!day) continue;
				rememberDay(day);
				this.onSaved?.(day);
			}
			this.trouble = later.length ? 'server' : undefined;
		} catch {
			this.trouble = 'offline';
		} finally {
			this.#current = undefined;
		}
	}
}

export const outbox = new Outbox();

/** Whether the server answers. `navigator.onLine` only knows about the network, not the server. */
export async function isReachable() {
	try {
		const response = await fetch(resolve('/healthz'), {
			cache: 'no-store',
			signal: AbortSignal.timeout(4000)
		});
		return response.ok;
	} catch {
		return false;
	}
}
