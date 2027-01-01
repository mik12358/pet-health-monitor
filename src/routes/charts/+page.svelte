<script lang="ts">
	import { resolve } from '$app/paths';
	import Chart, { type Reading } from '#lib/components/charts/Chart.svelte';
	import { barOption, LANE, stackOption, weightOption } from '#lib/components/charts/options.js';
	import DayStrip from '#lib/components/charts/DayStrip.svelte';
	import PeriodForm from '#lib/components/PeriodForm.svelte';
	import type { Bucket } from '#lib/domain/charts.js';
	import { formatDayMonth, formatShortDate } from '#lib/domain/dates.js';
	import { episodeTypes, foodKinds } from '#lib/domain/options.js';
	import { formatWeight } from '#lib/domain/weight.js';
	import { episodeLabels, kindLabels } from '#lib/labels.js';
	import { m } from '#lib/paraglide/messages.js';
	import { getLocale } from '#lib/paraglide/runtime.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const locale = getLocale();
	const charts = $derived(data.charts);
	const colors = ['var(--series-1)', 'var(--series-2)', 'var(--series-3)', 'var(--series-other)'];
	const missing = { name: m.not_recorded(), color: 'var(--line)' };

	const oneDecimal = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
	const whole = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 });
	const number = (value: number | null, format = oneDecimal) =>
		value === null ? '–' : format.format(value);
	const link = (date: string) => `${resolve('/')}?date=${date}`;
	/** A day with a link, or a week with its two ends. */
	const place = ({ start, end }: Bucket) =>
		start === end
			? { title: formatShortDate(start, locale), href: link(start) }
			: {
					title: m.chart_week({
						start: formatDayMonth(start, locale),
						end: formatDayMonth(end, locale)
					})
				};

	const labels = $derived(charts.buckets.map(({ start }) => formatDayMonth(start, locale)));

	const kilograms = $derived(charts.weight.map((grams) => (grams === null ? null : grams / 1000)));
	const weightChange = $derived.by(() => {
		const known = charts.weight.filter((grams) => grams !== null);
		if (!known.length) return undefined;
		const last = known[known.length - 1];
		const change = new Intl.NumberFormat(locale, {
			minimumFractionDigits: 2,
			maximumFractionDigits: 2,
			signDisplay: 'exceptZero'
		}).format((last - known[0]) / 1000);
		return m.chart_weight_change({ last: formatWeight(last, locale), change });
	});
	const readWeight = (i: number): Reading => ({
		title: formatShortDate(charts.dates[i], locale),
		href: link(charts.dates[i]),
		rows: [
			{
				name: `${m.weight()} (kg)`,
				value: charts.weight[i] === null ? '–' : formatWeight(charts.weight[i], locale),
				color: colors[0]
			},
			{
				name: m.nav_treatments(),
				value:
					charts.bands
						.filter(({ from, to }) => from <= i && i <= to)
						.map(({ name }) => name)
						.join(', ') || '–'
			}
		]
	});

	const readCount =
		(key: 'pee' | 'poop', name: string) =>
		(i: number): Reading => ({
			...place(charts.buckets[i]),
			rows: [
				{ name, value: number(charts[key].values[i]), color: colors[0] },
				...(charts[key].moving
					? [
							{
								name: m.chart_moving_average(),
								value: number(charts[key].moving[i]),
								color: 'var(--ink)'
							}
						]
					: [])
			]
		});
	const readFood = (i: number): Reading => ({
		...place(charts.buckets[i]),
		rows: foodKinds.map((kind, layer) => ({
			name: `${kindLabels[kind]()} (g)`,
			value: number(charts.food[i]?.[layer] ?? null, whole),
			color: colors[layer]
		}))
	});
	const readEpisodes = (i: number): Reading => ({
		...place(charts.weeks[i]),
		rows: episodeTypes.map((type, layer) => ({
			name: episodeLabels[type](),
			value: String(charts.episodes[i][layer]),
			color: colors[layer]
		}))
	});
	const episodeTotal = $derived(charts.episodes.flat().reduce((a, b) => a + b, 0));

	const counters = $derived([
		{ key: 'pee' as const, title: m.pee() },
		{ key: 'poop' as const, title: m.poop() }
	]);
	const percent = (part: number, whole: number) => Math.floor((part / whole) * 100);
</script>

<svelte:head><title>{m.nav_charts()} · {m.app_name()}</title></svelte:head>

<h1 class="title">{m.nav_charts()}</h1>
<div class="mt-4"><PeriodForm wide period={data.period} lengths={[7, 30, 90, 365]} /></div>

<div class="mt-8 grid gap-x-12 gap-y-10 lg:grid-cols-2">
	{#if weightChange || charts.bands.length}
		<Chart
			title={m.chart_weight()}
			subtitle={weightChange}
			note={m.chart_weight_unit()}
			option={weightOption(
				charts.dates.map((date) => formatDayMonth(date, locale)),
				kilograms,
				charts.bands,
				locale
			)}
			length={charts.dates.length}
			read={readWeight}
			height={240 + charts.bands.length * LANE}
		/>
	{:else}{@render empty(m.chart_weight())}{/if}

	{#each counters as { key, title } (key)}
		{#if charts[key].average === null}
			{@render empty(title)}
		{:else}
			<Chart
				{title}
				subtitle={m.chart_average({ average: number(charts[key].average) })}
				note={charts.weekly ? m.chart_weekly() : undefined}
				legend={[
					...(charts.weekly
						? []
						: [{ name: m.chart_moving_average(), color: 'var(--ink)', line: true }]),
					missing
				]}
				option={barOption(labels, charts[key].values, charts[key].moving)}
				length={charts.buckets.length}
				read={readCount(key, title)}
			/>
		{/if}
	{/each}

	{#if charts.food.some((row) => row)}
		<Chart
			title={m.chart_food()}
			note={charts.weekly ? `${m.chart_food_unit()}. ${m.chart_weekly()}` : m.chart_food_unit()}
			legend={[
				...foodKinds
					.map((kind, i) => ({ name: kindLabels[kind](), color: colors[i], layer: i }))
					.filter(({ layer }) => charts.food.some((row) => row?.[layer])),
				missing
			]}
			option={stackOption(labels, charts.food, colors)}
			length={charts.buckets.length}
			read={readFood}
		/>
	{:else}{@render empty(m.chart_food())}{/if}

	{#if episodeTotal}
		<Chart
			title={m.chart_episodes()}
			subtitle={m.chart_total({ count: episodeTotal })}
			legend={episodeTypes
				.map((type, i) => ({ name: episodeLabels[type](), color: colors[i], layer: i }))
				.filter(({ layer }) => charts.episodes.some((row) => row[layer]))}
			option={stackOption(
				charts.weeks.map(({ start }) => formatDayMonth(start, locale)),
				charts.episodes,
				colors
			)}
			length={charts.weeks.length}
			read={readEpisodes}
		/>
	{:else}{@render empty(m.chart_episodes())}{/if}

	{#if charts.adherence.length}
		<section>
			<h2 class="heading">{m.chart_adherence()}</h2>
			<p class="text-sm text-muted">{m.chart_adherence_text()}</p>
			<ul>
				{#each charts.adherence as item (item.id)}
					<li class="mt-4">
						<div class="flex justify-between gap-3 font-semibold">
							<span>{item.name}</span><span>{percent(item.taken, item.planned)}%</span>
						</div>
						<div class="mt-1 flex h-3 gap-0.5 overflow-hidden rounded" aria-hidden="true">
							{#each [{ count: item.taken, color: 'bg-series-1' }, { count: item.skipped, color: 'bg-series-2' }, { count: item.missing, color: 'bg-line' }] as { count, color } (color)}
								{#if count}<span class={color} style:flex-grow={count}></span>{/if}
							{/each}
						</div>
						<p class="mt-1 text-sm text-muted">{m.chart_adherence_detail(item)}</p>
					</li>
				{/each}
			</ul>
		</section>
	{:else}{@render empty(m.chart_adherence())}{/if}

	<section class="min-w-0 lg:col-span-2">
		<h2 class="heading">{m.chart_calendar()}</h2>
		<DayStrip dates={charts.dates} marks={charts.marks} />
		{#if charts.notes.length}
			<h3 class="mt-6 font-semibold">{m.chart_notes()}</h3>
			<ul class="max-w-xl">
				{#each charts.notes as note (note.text)}
					<li class="mt-3">
						<div class="flex justify-between gap-3">
							<span>{note.text}</span>
							<span class="font-semibold">{m.chart_note_days({ count: note.count })}</span>
						</div>
						<div class="mt-1 h-2 rounded bg-soft" aria-hidden="true">
							<div
								class="h-full rounded bg-series-1"
								style:width="{(note.count / charts.dates.length) * 100}%"
							></div>
						</div>
					</li>
				{/each}
			</ul>
		{/if}
	</section>
</div>

{#snippet empty(title: string)}
	<section>
		<h2 class="heading">{title}</h2>
		<p class="mt-2 text-muted">{m.chart_empty()}</p>
	</section>
{/snippet}
