import { redirect } from '@sveltejs/kit';
import { sequence, type Handle, type ServerInit } from '@sveltejs/kit/hooks';
import { resolve as path } from '$app/paths';
import { getTextDirection } from '#lib/paraglide/runtime.js';
import { paraglideMiddleware } from '#lib/paraglide/server.js';
import { getUser, hasUsers } from '#lib/server/auth.js';
import { startNightlyBackups } from '#lib/server/nightly-backup.js';
import { openDatabase } from '#lib/server/db/index.js';

export const init: ServerInit = () => {
	openDatabase();
	startNightlyBackups();
};

const language: Handle = ({ event, resolve }) =>
	paraglideMiddleware(event.request, ({ request, locale }) =>
		resolve(
			{ ...event, request },
			{
				transformPageChunk: ({ html }) =>
					html
						.replace('%paraglide.lang%', locale)
						.replace('%paraglide.dir%', getTextDirection(locale))
			}
		)
	);

const open = new Set(['/login', '/setup', '/healthz', '/offline']);

/** Everything needs a signed-in user, except the pages listed above. */
const access: Handle = async ({ event, resolve }) => {
	event.locals.user = null;
	const route = event.route.id;
	if (route === '/healthz') return resolve(event);

	event.locals.user = await getUser(event);
	if (!event.locals.user && !(route && open.has(route))) {
		if (event.url.pathname.startsWith('/api/')) return new Response(null, { status: 401 });
		redirect(303, hasUsers(openDatabase().db) ? path('/login') : path('/setup'));
	}
	const response = await resolve(event);
	response.headers.set('x-frame-options', 'DENY');
	response.headers.set('x-content-type-options', 'nosniff');
	response.headers.set('referrer-policy', 'same-origin');
	return response;
};

export const handle = sequence(language, access);
