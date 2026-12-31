import { defineEnvVars } from '@sveltejs/kit/env';

export const variables = defineEnvVars({
	DATA_DIR: {
		description: 'Folder that holds the database, the photos and the backups.',
		schema: (value) => value || './data'
	},
	APP_HOST: {
		description: 'Name or address of the HTTPS site, for the instructions to install the app.',
		schema: (value) => value || 'localhost'
	},
	HTTPS_PORT: {
		description: 'Port of the HTTPS site, for the same instructions.',
		schema: (value) => value || '8443'
	},
	APP_TIMEZONE: {
		description: 'IANA time zone that decides when a day starts and ends.',
		schema: (value) => {
			const zone = value || 'Europe/Rome';
			new Intl.DateTimeFormat('en', { timeZone: zone }); // throws on an unknown zone
			return zone;
		}
	}
});
