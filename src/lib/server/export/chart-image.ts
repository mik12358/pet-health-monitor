import type { EChartsCoreOption } from 'echarts/core';
import { init } from '#lib/components/charts/echarts.js';
import { FONT } from '#lib/components/charts/options.js';

/** The light colours of `layout.css`, because a PDF has no CSS variables. */
export const colors = {
	bg: '#ffffff',
	soft: '#eef7f5',
	line: '#e3e9e8',
	ink: '#14211f',
	muted: '#566664',
	accent: '#0b7a75',
	'series-1': '#0b9088',
	'series-2': '#d9772b',
	'series-3': '#7a5cf0',
	'series-other': '#8a9896'
} as const;

/** Draws one of the charts of the page as an SVG for paper, in a font that the PDF has. */
export function chartImage(
	option: EChartsCoreOption,
	width: number,
	height: number,
	font: string
): string {
	const chart = init(null, null, { renderer: 'svg', ssr: true, width, height });
	try {
		// Nothing can overflow the drawing, so the last date needs room on the right.
		const grid = [option.grid ?? []].flat().map((one) => ({ ...one, right: 22 }));
		chart.setOption({ animation: false, textStyle: { fontFamily: FONT }, ...option, grid });
		return chart
			.renderToSVGString()
			.replace(/var\(--([\w-]+)\)/g, (_, name: string) => colors[name as keyof typeof colors])
			.replaceAll(FONT, font);
	} finally {
		chart.dispose();
	}
}
