import { openDatabase } from '#lib/server/db/index.js';
import type { RequestHandler } from './$types';

/** Used by Docker to know that the app and its database respond. */
export const GET: RequestHandler = () => {
	openDatabase().client.prepare('select 1 from pet limit 1').get();
	return new Response('ok', { headers: { 'cache-control': 'no-store' } });
};
