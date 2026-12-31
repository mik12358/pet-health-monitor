import { defineParams } from '@sveltejs/kit/params';

const sections = ['history', 'charts', 'treatments'] as const;

export const params = defineParams({
	section: (value) => sections.find((section) => section === value)
});
