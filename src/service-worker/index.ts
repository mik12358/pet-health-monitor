import { version } from '$app/env';
import { assets, immutable } from '$app/manifest';
import { resolve } from '$app/paths';
import { self } from '$app/service-worker';

// Opens the app without a connection. Pages always come from the server when it answers, so nothing
// old is shown by mistake. When it doesn't, /offline shows the copy that the app keeps.

const FILES = `files-${version}`;
const PHOTOS = 'photos';
const OFFLINE = resolve('/offline');
// Away from home the address of the server may never answer, instead of failing. Today is light and
// works offline, so it waits less than the other pages, which can take longer to prepare.
const timeoutFor = (url: URL) =>
	[resolve('/'), `${resolve('/')}__data.json`].includes(url.pathname) ? 4000 : 20_000;

const files = new Set([...immutable, ...assets].map(({ path }) => resolve(path)));

self.addEventListener('install', (event) => {
	const prepare = async () => {
		const cache = await caches.open(FILES);
		// Without cookies the page holds nothing about the user.
		await cache.addAll([...files, new Request(OFFLINE, { credentials: 'omit' })]);
		await self.skipWaiting();
	};
	event.waitUntil(prepare());
});

self.addEventListener('activate', (event) => {
	const clean = async () => {
		for (const name of await caches.keys()) {
			if (name !== FILES && name !== PHOTOS) await caches.delete(name);
		}
		await self.clients.claim();
	};
	event.waitUntil(clean());
});

/** Fails when the answer does not start in time. Once it has started it can take as long as it needs. */
async function inTime(request: Request, url: URL) {
	const controller = new AbortController();
	const timer = setTimeout(() => controller.abort(), timeoutFor(url));
	try {
		return await fetch(request, { signal: controller.signal });
	} finally {
		clearTimeout(timer);
	}
}

async function openPage(request: Request, url: URL) {
	// The same for everyone, and it goes to the real page by itself when the server answers.
	if (url.pathname === OFFLINE) return (await caches.match(OFFLINE)) ?? fetch(request);
	try {
		const response = await inTime(request, url);
		// The proxy answers while the app itself is off.
		if (response.status < 502 || response.status > 504) return response;
	} catch {
		// Offline.
	}
	return Response.redirect(OFFLINE + (url.pathname === resolve('/') ? url.search : ''));
}

/** A photo never changes under the same name. Only the latest is kept. */
async function photo(request: Request) {
	const cache = await caches.open(PHOTOS);
	const known = await cache.match(request);
	if (known) return known;
	const response = await fetch(request);
	if (response.ok) {
		for (const old of await cache.keys()) await cache.delete(old);
		await cache.put(request, response.clone());
	}
	return response;
}

self.addEventListener('fetch', (event) => {
	const { request } = event;
	const url = new URL(request.url);
	if (request.method !== 'GET' || url.origin !== self.location.origin) return;
	// Files to download are not pages.
	if (url.pathname.startsWith(resolve('/settings/export/')) || url.pathname.endsWith('.crt'))
		return;
	if (request.mode === 'navigate') event.respondWith(openPage(request, url));
	else if (files.has(url.pathname)) {
		event.respondWith(caches.match(url.pathname).then((known) => known ?? fetch(request)));
	} else if (url.pathname.endsWith('/__data.json')) event.respondWith(inTime(request, url));
	else if (url.pathname.startsWith(resolve('/photos/'))) event.respondWith(photo(request));
});
