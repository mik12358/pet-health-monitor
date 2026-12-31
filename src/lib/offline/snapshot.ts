import { resolve } from '$app/paths';
import type { Snapshot } from '../../routes/api/offline/+server.js';
import type { Day } from '../server/services/days.js';

const KEY = 'snapshot';
export const PHOTOS_CACHE = 'photos';

/** Without a service worker, as over plain HTTP, the app can't open offline and a copy is no use. */
const isUseful = () => 'serviceWorker' in navigator;

export function readSnapshot(): Snapshot | null {
	try {
		return JSON.parse(localStorage.getItem(KEY) ?? 'null') as Snapshot | null;
	} catch {
		return null;
	}
}

function write(snapshot: Snapshot) {
	try {
		localStorage.setItem(KEY, JSON.stringify(snapshot));
	} catch {
		// Private browsing or a full disk: the app goes on without a copy.
	}
}

/** Downloads a fresh copy. The old one stays when that is not possible. */
export async function updateSnapshot() {
	if (!isUseful()) return;
	try {
		const response = await fetch(resolve('/api/offline'));
		if (response.ok && !response.redirected) write((await response.json()) as Snapshot);
	} catch {
		// Offline.
	}
}

/** Keeps the copy in step with a day that the server has just saved. */
export function rememberDay(day: Day) {
	const snapshot = readSnapshot();
	if (snapshot?.days[day.date]) {
		write({ ...snapshot, days: { ...snapshot.days, [day.date]: day } });
	}
}

/** Removes what this device knows about the cat, for when someone signs out. */
export function forgetSnapshot() {
	localStorage.removeItem(KEY);
	if ('caches' in window) void caches.delete(PHOTOS_CACHE);
}
