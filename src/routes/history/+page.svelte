<script lang="ts">
	import { untrack } from 'svelte';
	import { resolve } from '$app/paths';
	import { marks } from '#lib/components/charts/marks.js';
	import MarkLegend from '#lib/components/charts/MarkLegend.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import Options from '#lib/components/Options.svelte';
	import { daysOf, mondayOf } from '#lib/domain/charts.js';
	import { daysBetween } from '#lib/domain/cycle.js';
	import { addDays, formatDate } from '#lib/domain/dates.js';
	import { formatWeight } from '#lib/domain/weight.js';
	import { episodeLabels, labelOf } from '#lib/labels.js';
	import { m } from '#lib/paraglide/messages.js';
	import { getLocale } from '#lib/paraglide/runtime.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	type Day = PageProps['data']['days'][number];
	const locale = getLocale();
	const formatter = (options: Intl.DateTimeFormatOptions) => {
		const format = new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' });
		return (date: string) => format.format(new Date(`${date}T00:00:00Z`));
	};
	const monthName = formatter({ month: 'long', year: 'numeric' });
	const weekday = formatter({ weekday: 'short' });
	const weekdayAndNumber = formatter({ weekday: 'short', day: 'numeric' });
	const month = $derived(monthName(data.start));
	const offset = $derived(daysBetween(mondayOf(data.start), data.start));
	const monday = $derived(mondayOf(data.start));
	const future = $derived(daysOf(data.start, data.lastDay).slice(data.days.length));

	const filters: Record<string, (day: Day) => boolean> = {
		all: () => true,
		episodes: (day) => day.episodes.length > 0,
		notes: (day) => day.notes.length > 0,
		weight: (day) => day.weight !== null,
		incomplete: (day) => !day.confirmed
	};
	let filter = $state('all');
	const shown = $derived(data.days.filter(filters[filter]).reverse());

	// Food stays hidden until asked for, and this browser remembers the choice.
	let showFood = $state(untrack(() => data.showFood));
	const rememberFood = () => {
		document.cookie = `history-food=${showFood ? 1 : 0}; path=/; max-age=31536000; samesite=lax`;
	};

	const meals = (day: Day) =>
		day.meals
			.map(({ food, eaten, offered }) => {
				const grams = eaten ?? offered;
				return grams === null ? food : `${food} ${grams}\u00a0g`;
			})
			.join(', ');
	const events = (day: Day) =>
		[...day.episodes.map(({ type }) => labelOf(episodeLabels, type)), ...day.notes].join(' · ');
</script>

<svelte:head><title>{m.nav_history()} · {m.app_name()}</title></svelte:head>

<h1 class="title">{m.nav_history()}</h1>

<div class="mt-4 grid gap-10 lg:grid-cols-[24rem_1fr] lg:gap-12">
	<section>
		<div class="flex items-center gap-2">
			<h2 class="heading flex-1 first-letter:uppercase">{month}</h2>
			<a
				class="round border border-line"
				href="{resolve('/history')}?month={data.previous}"
				data-sveltekit-reset="false"
				aria-label={m.month_previous()}
			>
				<Icon name="left" />
			</a>
			{#if data.next}
				<a
					class="round border border-line"
					href="{resolve('/history')}?month={data.next}"
					data-sveltekit-reset="false"
					aria-label={m.month_next()}
				>
					<Icon name="right" />
				</a>
			{:else}<span class="round"></span>{/if}
		</div>
		<div class="mt-3 grid grid-cols-7 gap-1 text-center">
			{#each { length: 7 }, i}
				<span class="text-xs text-muted">{weekday(addDays(monday, i))}</span>
			{/each}
			{#each { length: offset }, i (i)}<span></span>{/each}
			{#each data.days as day (day.date)}
				{const mark = $derived(marks[day.mark])}
				<a
					href="{resolve('/')}?date={day.date}"
					aria-label="{formatDate(day.date, locale)}: {mark.label()}"
					class={[
						'relative grid aspect-square min-h-11 place-items-center rounded-xl font-semibold',
						mark.class
					]}
				>
					{Number(day.date.slice(8))}
					{#if mark.symbol}
						<span aria-hidden="true" class="absolute right-1.5 bottom-0.5 text-xs">
							{mark.symbol}
						</span>
					{/if}
				</a>
			{/each}
			{#each future as date (date)}
				<span class="grid aspect-square min-h-11 place-items-center text-muted opacity-60">
					{Number(date.slice(8))}
				</span>
			{/each}
		</div>
		<MarkLegend />
	</section>

	<section class="min-w-0">
		<div class="flex flex-wrap items-center justify-between gap-3">
			<h2 class="heading">{m.history_days()}</h2>
			<label class="flex items-center gap-3 font-semibold">
				{m.filter()}
				<select class="field" bind:value={filter}>
					<Options
						labels={{
							all: m.filter_all,
							episodes: m.filter_episodes,
							notes: m.filter_notes,
							weight: m.filter_weight,
							incomplete: m.filter_incomplete
						}}
					/>
				</select>
			</label>
		</div>
		<label class="mt-3 flex min-h-11 w-fit items-center gap-3">
			<input
				type="checkbox"
				class="size-5 accent-accent"
				bind:checked={showFood}
				onchange={rememberFood}
			/>
			{m.history_show_food()}
		</label>
		{#if shown.length}
			<table class="mt-3 w-full text-left text-sm tabular-nums">
				<thead>
					<tr class="border-b border-line">
						{#each [m.field_date(), m.pee(), m.poop(), m.weight()] as title (title)}
							<th class="py-2 pr-3">{title}</th>
						{/each}
						{#if showFood}<th class="hidden py-2 pr-3 lg:table-cell">{m.food()}</th>{/if}
						<th class="hidden py-2 lg:table-cell">{m.notes_and_episodes()}</th>
					</tr>
				</thead>
				{#each shown as day (day.date)}
					{const food = $derived(showFood ? meals(day) : '')}
					<tbody class="border-b border-line align-top">
						<tr>
							<th class="py-2 pr-3 font-normal whitespace-nowrap">
								<a
									class="font-semibold text-accent underline"
									href="{resolve('/')}?date={day.date}"
								>
									{weekdayAndNumber(day.date)}
								</a>
								{#if !day.confirmed}
									<span class="block text-xs text-muted">
										{day.mark === 'none' ? m.not_recorded() : m.day_incomplete()}
									</span>
								{/if}
							</th>
							<td class="py-2 pr-3">{day.pee ?? '–'}</td>
							<td class="py-2 pr-3">{day.poop ?? '–'}</td>
							<td class="py-2 pr-3">{day.weight ? formatWeight(day.weight, locale) : '–'}</td>
							{#if showFood}
								<td class="hidden py-2 pr-3 lg:table-cell">{food || '–'}</td>
							{/if}
							<td class="hidden py-2 lg:table-cell">{events(day) || '–'}</td>
						</tr>
						{#if food || events(day)}
							<tr class="lg:hidden">
								<td colspan="4" class="pb-3 text-muted">
									{[food, events(day)].filter(Boolean).join(' · ')}
								</td>
							</tr>
						{/if}
					</tbody>
				{/each}
			</table>
		{:else}
			<p class="mt-4 text-muted">{m.history_none()}</p>
		{/if}
	</section>
</div>
