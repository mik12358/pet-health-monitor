<script lang="ts">
	import { resolve } from '$app/paths';
	import { mondayOf } from '#lib/domain/charts.js';
	import { daysBetween } from '#lib/domain/cycle.js';
	import { formatDate, formatDayMonth } from '#lib/domain/dates.js';
	import { getLocale } from '#lib/paraglide/runtime.js';
	import { marks, type Mark } from './marks.js';
	import MarkLegend from './MarkLegend.svelte';

	let { dates, marks: values }: { dates: string[]; marks: Mark[] } = $props();

	const locale = getLocale();
	const offset = $derived(daysBetween(mondayOf(dates[0]), dates[0]));
	const weeks = $derived(Math.ceil((offset + dates.length) / 7));

	/** Long periods open on the latest days. */
	const showEnd = (node: HTMLElement) => {
		node.scrollLeft = node.scrollWidth + dates.length;
	};
</script>

<MarkLegend />
<div class="mt-3 overflow-x-auto p-1" {@attach showEnd}>
	<div class="grid w-max grid-flow-col grid-rows-[repeat(8,auto)] gap-1">
		{#each { length: weeks }, week}
			<span class="h-5 w-6 text-xs whitespace-nowrap text-muted" style:grid-row="1">
				{week % 4 === 0 ? formatDayMonth(dates[Math.max(0, week * 7 - offset)], locale) : ''}
			</span>
			{#each { length: 7 }, weekday}
				{const index = $derived(week * 7 + weekday - offset)}
				{#if dates[index]}
					{const mark = $derived(marks[values[index]])}
					<a
						href="{resolve('/')}?date={dates[index]}"
						title="{formatDate(dates[index], locale)}: {mark.label()}"
						aria-label="{formatDate(dates[index], locale)}: {mark.label()}"
						class={[
							'grid size-6 place-items-center rounded text-sm leading-none font-bold',
							mark.class
						]}
					>
						{mark.symbol}
					</a>
				{:else}<span class="size-6"></span>{/if}
			{/each}
		{/each}
	</div>
</div>
