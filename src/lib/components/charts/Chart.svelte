<script lang="ts" module>
	export type Reading = {
		title: string;
		href?: string;
		rows: { name: string; value: string; color?: string }[];
	};
</script>

<script lang="ts">
	import type { EChartsCoreOption, EChartsType } from 'echarts/core';
	import { onMount } from 'svelte';
	import { m } from '#lib/paraglide/messages.js';
	import { FONT } from './options.js';

	type Props = {
		title: string;
		subtitle?: string;
		note?: string;
		legend?: { name: string; color: string; line?: boolean }[];
		option: EChartsCoreOption;
		/** How many positions the horizontal axis has. */
		length: number;
		/** What the chart says at one position, for the tooltip, the selection and the table. */
		read: (index: number) => Reading;
		height?: number;
	};
	let { title, subtitle, note, legend = [], option, length, read, height = 240 }: Props = $props();

	let element: HTMLDivElement;
	let chart = $state.raw<EChartsType>();
	let selected = $state<number>();
	let showTable = $state(false);
	const reading = $derived(
		selected !== undefined && selected < length ? read(selected) : undefined
	);

	/** Built from nodes, never from HTML, because names are written by people. */
	function tooltip(index: number) {
		const add = (parent: HTMLElement, tag: string, className: string, text = '') => {
			const node = document.createElement(tag);
			node.className = className;
			node.textContent = text;
			parent.append(node);
			return node;
		};
		const box = document.createElement('div');
		const { title: heading, rows } = read(index);
		add(box, 'div', 'mb-1 text-muted', heading);
		for (const row of rows) {
			const line = add(box, 'div', 'flex items-center gap-2');
			if (row.color) add(line, 'span', 'h-0.5 w-3').style.background = row.color;
			add(line, 'strong', '', row.value);
			add(line, 'span', 'text-muted', row.name);
		}
		return box;
	}

	onMount(() => {
		let observer: ResizeObserver | undefined;
		let gone = false;
		void import('./echarts.js').then(
			({ init }) => {
				if (gone) return;
				const created = init(element, null, { renderer: 'svg' });
				created.getZr().on('click', ({ offsetX, offsetY }) => {
					const index = Number(created.convertFromPixel({ gridIndex: 0 }, [offsetX, offsetY])[0]);
					if (index >= 0 && index < length) selected = index;
				});
				observer = new ResizeObserver(() => created.resize());
				observer.observe(element);
				chart = created;
			},
			// Offline, or an old page after an update. The table needs nothing more.
			() => (showTable = true)
		);
		return () => {
			gone = true;
			observer?.disconnect();
			chart?.dispose();
		};
	});

	$effect(() => {
		chart?.setOption(
			{
				animation: false,
				textStyle: { fontFamily: FONT },
				...option,
				tooltip: {
					trigger: 'axis',
					confine: true,
					backgroundColor: 'var(--bg)',
					borderColor: 'var(--line)',
					textStyle: { color: 'var(--ink)', fontSize: 14 },
					axisPointer: { type: 'line', lineStyle: { color: 'var(--muted)', type: 'solid' } },
					formatter: (items: { dataIndex: number }[]) =>
						items.length ? tooltip(items[0].dataIndex) : ''
				}
			},
			{ notMerge: true }
		);
	});
</script>

<section class="min-w-0">
	<h2 class="heading">{title}</h2>
	{#if subtitle}<p class="font-semibold">{subtitle}</p>{/if}
	{#if note}<p class="text-sm text-muted">{note}</p>{/if}
	{#if legend.length}
		<ul class="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
			{#each legend as item (item.name)}
				<li class="flex items-center gap-2">
					<span class={item.line ? 'h-0.5 w-4' : 'size-3 rounded-sm'} style:background={item.color}
					></span>{item.name}
				</li>
			{/each}
		</ul>
	{/if}
	<div
		bind:this={element}
		role="img"
		aria-label="{title}. {subtitle ?? ''}"
		class="mt-2 w-full"
		style:height="{height}px"
	></div>
	{#if reading}
		<div role="status" class="flex flex-wrap items-center gap-x-4 rounded-2xl bg-soft px-4 py-2">
			<strong>{reading.title}</strong>
			{#each reading.rows as row (row.name)}<span>{row.name}: {row.value}</span>{/each}
			{#if reading.href}
				<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- resolved by the page -->
				<a class="button-quiet -mx-3" href={reading.href}>{m.open_day()}</a>
			{/if}
		</div>
	{/if}
	<details bind:open={showTable}>
		<summary class="min-h-11 cursor-pointer py-2 text-sm font-semibold text-accent">
			{m.as_table()}
		</summary>
		{#if showTable}
			<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
			<div class="max-h-80 overflow-auto" tabindex="0" role="region" aria-label={title}>
				<table class="w-full text-left text-sm tabular-nums">
					<thead class="sticky top-0 bg-bg">
						<tr>
							<th class="py-2 pr-4">{m.field_date()}</th>
							{#each read(0).rows as row (row.name)}<th class="py-2 pr-4">{row.name}</th>{/each}
						</tr>
					</thead>
					<tbody>
						{#each { length }, index}
							{const line = $derived(read(index))}
							<tr class="border-t border-line">
								<th class="py-2 pr-4 font-normal">
									{#if line.href}
										<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- resolved by the page -->
										<a class="text-accent underline" href={line.href}>{line.title}</a>
									{:else}{line.title}{/if}
								</th>
								{#each line.rows as row (row.name)}<td class="py-2 pr-4">{row.value}</td>{/each}
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		{/if}
	</details>
</section>
