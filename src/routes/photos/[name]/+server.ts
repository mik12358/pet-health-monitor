import { error } from '@sveltejs/kit';
import { DATA_DIR } from '$app/env/private';
import { readPhoto } from '#lib/server/services/photos.js';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = ({ params }) => {
	const photo = readPhoto(DATA_DIR, params.name);
	if (!photo) error(404);
	// A new photo gets a new name, so a browser can keep this one.
	return new Response(photo.bytes, {
		headers: { 'content-type': photo.type, 'cache-control': 'private, max-age=31536000, immutable' }
	});
};
