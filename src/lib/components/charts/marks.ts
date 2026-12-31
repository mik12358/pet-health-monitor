import { m } from '#lib/paraglide/messages.js';

/** How a day looks in the calendars. The shape changes with the colour, not only the colour. */
export const marks = {
	episode: { label: m.day_episode, class: 'bg-series-2 text-black', symbol: '!' },
	note: { label: m.day_note, class: 'bg-accent text-on-accent', symbol: '•' },
	recorded: { label: m.day_recorded, class: 'border border-series-1 bg-soft', symbol: '' },
	incomplete: {
		label: m.day_incomplete,
		class: 'border border-dashed border-series-1',
		symbol: ''
	},
	none: { label: m.not_recorded, class: 'bg-line/60', symbol: '' }
} as const;

export type Mark = keyof typeof marks;
