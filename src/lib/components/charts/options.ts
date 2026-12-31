import type { EChartsCoreOption } from 'echarts/core';

type Values = (number | null)[];
type CustomApi = {
	value: (dimension: number) => number;
	coord: (point: [number, number]) => [number, number];
	size: (point: [number, number]) => [number, number];
};

export const FONT = "'Figtree Variable', system-ui, sans-serif";
// ECharts mixes colours for highlights by itself, and can't do that with CSS variables.
const still = { emphasis: { disabled: true } };

const axisText = { color: 'var(--muted)', fontSize: 12 };
const grid = { left: 4, right: 8, top: 12, bottom: 4, containLabel: true };

const xAxis = (labels: string[]) => ({
	type: 'category',
	data: labels,
	axisTick: { show: false },
	axisLine: { lineStyle: { color: 'var(--line)' } },
	axisLabel: { ...axisText, hideOverlap: true }
});
const yAxis = (more: object = {}) => ({
	type: 'value',
	splitLine: { lineStyle: { color: 'var(--line)' } },
	axisLabel: axisText,
	...more
});

/** A grey background where nothing was recorded, so that it never looks like a zero. */
const missingBars = (values: Values) => ({
	type: 'bar',
	data: values.map((value) => (value === null ? 1 : null)),
	// Its own axis, or the other bars would have to share their width with it.
	xAxisIndex: 1,
	yAxisIndex: 1,
	barWidth: '100%',
	silent: true,
	z: 0,
	itemStyle: { color: 'var(--line)', opacity: 0.55 }
});
const hiddenAxis = { type: 'value', show: false, min: 0, max: 1 };

const bar = { ...still, type: 'bar', barMaxWidth: 24, barCategoryGap: '25%', cursor: 'pointer' };

/** Bars for one measure, with an optional line for its average. A zero keeps a thin mark. */
export function barOption(
	labels: string[],
	values: Values,
	moving: Values | null
): EChartsCoreOption {
	return {
		grid,
		xAxis: [xAxis(labels), { ...xAxis(labels), show: false }],
		yAxis: [yAxis({ minInterval: 1 }), hiddenAxis],
		series: [
			missingBars(values),
			{
				...bar,
				data: values,
				barMinHeight: 3,
				itemStyle: { color: 'var(--series-1)', borderRadius: [4, 4, 0, 0] }
			},
			...(moving
				? [
						{
							...still,
							type: 'line',
							data: moving,
							showSymbol: false,
							silent: true,
							lineStyle: { color: 'var(--ink)', width: 2 },
							itemStyle: { color: 'var(--ink)' }
						}
					]
				: [])
		]
	};
}

/** Bars in layers. `rows` has one list for each position, or null where nothing was recorded. */
export function stackOption(
	labels: string[],
	rows: (number[] | null)[],
	colors: string[]
): EChartsCoreOption {
	return {
		grid,
		xAxis: [xAxis(labels), { ...xAxis(labels), show: false }],
		yAxis: [yAxis({ minInterval: 1 }), hiddenAxis],
		series: [
			missingBars(rows.map((row) => (row ? 0 : null))),
			...colors.map((color, layer) => ({
				...bar,
				stack: 'all',
				data: rows.map((row) => ({
					value: row?.[layer] || null,
					// Only the top of a stack is rounded.
					itemStyle: {
						borderRadius: row?.slice(layer + 1).some((value) => value > 0) ? 0 : [4, 4, 0, 0]
					}
				})),
				itemStyle: { color, borderColor: 'var(--bg)', borderWidth: 1 }
			}))
		]
	};
}

export const LANE = 26;

/** Weights as a line through the measured days, over one lane for each treatment. */
export function weightOption(
	labels: string[],
	kilograms: Values,
	bands: { name: string; from: number; to: number }[],
	locale: string
): EChartsCoreOption {
	const lanes = bands.length * LANE;
	const x = xAxis(labels);
	return {
		grid: [
			{ ...grid, bottom: lanes + 4 },
			{ ...grid, containLabel: false, left: 40, top: undefined, bottom: 0, height: lanes }
		],
		xAxis: [x, { ...x, gridIndex: 1, show: false }],
		yAxis: [
			yAxis({
				scale: true,
				splitNumber: 4,
				axisLabel: {
					...axisText,
					formatter: (value: number) => new Intl.NumberFormat(locale).format(value)
				}
			}),
			{
				type: 'value',
				show: false,
				gridIndex: 1,
				min: 0,
				max: Math.max(1, bands.length),
				inverse: true
			}
		],
		series: [
			{
				...still,
				type: 'line',
				data: kilograms,
				connectNulls: true,
				showAllSymbol: true,
				symbol: 'circle',
				symbolSize: 8,
				cursor: 'pointer',
				lineStyle: { color: 'var(--series-1)', width: 2 },
				itemStyle: { color: 'var(--series-1)', borderColor: 'var(--bg)', borderWidth: 1 }
			},
			{
				type: 'custom',
				xAxisIndex: 1,
				yAxisIndex: 1,
				silent: true,
				tooltip: { show: false },
				data: bands.map(({ from, to }, lane) => [from, to, lane]),
				renderItem: (_: unknown, api: CustomApi) => {
					const step = api.size([1, 0])[0];
					const [left, top] = api.coord([api.value(0), api.value(2)]);
					const right = api.coord([api.value(1), api.value(2)])[0];
					const width = right - left + step;
					// A short band near the right edge has its name before it, where there is room.
					const nameWidth = bands[api.value(2)].name.length * 7 + 16;
					const before =
						left + Math.max(width, nameWidth) > api.coord([labels.length - 1, 0])[0] + step;
					return {
						type: 'rect',
						shape: { x: left - step / 2, y: top + 3, width, height: LANE - 6, r: 4 },
						style: { fill: 'var(--series-1)', opacity: 0.2 },
						textConfig: before
							? { position: 'left', distance: 6 }
							: { position: 'insideLeft', distance: 8 },
						textContent: {
							style: {
								text: bands[api.value(2)].name,
								fill: 'var(--ink)',
								fontFamily: FONT,
								fontSize: 12
							}
						}
					};
				}
			}
		]
	};
}
