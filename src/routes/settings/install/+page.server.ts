import { APP_HOST, HTTPS_PORT } from '$app/env/private';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = () => ({
	address: `https://${APP_HOST}${HTTPS_PORT === '443' ? '' : `:${HTTPS_PORT}`}`,
	isLocalhost: APP_HOST === 'localhost'
});
