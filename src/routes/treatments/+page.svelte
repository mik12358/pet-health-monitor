<script lang="ts">
	import { enhance } from '$app/forms';
	import Icon from '#lib/components/Icon.svelte';
	import { formatShortDate } from '#lib/domain/dates.js';
	import { doseLabel, progressLabel, todayModeLabels } from '#lib/labels.js';
	import { m } from '#lib/paraglide/messages.js';
	import { getLocale } from '#lib/paraglide/runtime.js';
	import type { PageProps } from './$types';
	import TreatmentForm from './TreatmentForm.svelte';

	let { data, form }: PageProps = $props();

	type Item = PageProps['data']['treatments'][number];
	const locale = getLocale();
	let editing = $state<string>(); // the id of a treatment, or "new"
	/** The answer to an earlier form. It no longer matters once another one is opened. */
	let old = $state.raw<PageProps['form']>();
	const message = $derived(form === old ? undefined : form?.message);
	function open(key?: string) {
		editing = key;
		old = form;
	}
	const close = () => open();

	const groups = $derived(
		[
			{ title: m.treatment_active, phase: 'active' },
			{ title: m.treatment_upcoming, phase: 'upcoming' },
			{ title: m.treatment_finished, phase: 'finished' }
		]
			.map((g) => ({ ...g, items: data.treatments.filter((t) => t.progress.phase === g.phase) }))
			.filter((g) => g.items.length)
	);

	const plan = (item: Item) =>
		[
			item.dose || item.times[0] ? doseLabel(item.dose, item.unit, locale) : null,
			item.times.filter(Boolean).join(', ') ||
				(item.dose ? m.time_unstated() : m.time_and_dose_unstated()),
			item.everyDays > 1 && m.every_n_days({ days: item.everyDays })
		]
			.filter(Boolean)
			.join(' · ');
	const dates = ({ startDate, endDate }: Item) => {
		const start = formatShortDate(startDate, locale);
		return endDate
			? m.cycle_dates({ start, end: formatShortDate(endDate, locale) })
			: m.cycle_since({ start });
	};
</script>

<svelte:head><title>{m.nav_treatments()} · {m.app_name()}</title></svelte:head>

<h1 class="title">{m.nav_treatments()}</h1>
<p class="mt-3 max-w-xl text-muted">
	{data.treatments.length ? m.treatments_text() : m.treatments_none()}
</p>

<div class="mt-4 max-w-3xl">
	{#if editing === 'new'}
		<TreatmentForm medications={data.medications} today={data.today} {message} onclose={close} />
	{:else}
		<button class="button" onclick={() => open('new')}>
			<Icon name="plus" />{m.treatment_add()}
		</button>
	{/if}

	{#each groups as group (group.phase)}
		<section class="mt-8">
			<h2 class="heading">{group.title()}</h2>
			<ul>
				{#each group.items as item (item.id)}
					<li class="border-b border-line py-4">
						{#if editing === item.id}
							<TreatmentForm
								{item}
								medications={data.medications}
								today={data.today}
								{message}
								onclose={close}
							/>
						{:else}
							{@render card(item)}
						{/if}
					</li>
				{/each}
			</ul>
		</section>
	{/each}
</div>

{#snippet card(item: Item)}
	<div class="flex items-start gap-3">
		<div class="flex-1">
			<h3 class="font-semibold">{item.name}</h3>
			<p class="text-sm text-muted">{plan(item)}</p>
		</div>
	</div>
	{#if item.progress.phase !== 'finished'}
		<p class="mt-2 font-semibold">{progressLabel(item.progress)}</p>
	{/if}
	{#if item.progress.phase === 'active' && item.progress.total}
		<div class="mt-2 h-2 overflow-hidden rounded-full bg-soft" aria-hidden="true">
			<div
				class="h-full rounded-full bg-accent"
				style:width="{(item.progress.day / item.progress.total) * 100}%"
			></div>
		</div>
	{/if}
	<p class="mt-2 text-sm text-muted">{dates(item)}</p>
	{#if item.progress.phase !== 'finished'}
		<p class="text-sm text-muted">
			{m.in_today()}: {todayModeLabels[item.inToday]().toLowerCase()}
		</p>
	{/if}
	{#if item.progress.phase !== 'upcoming'}
		<p class="text-sm text-muted">
			{m.doses_summary({ taken: item.taken, skipped: item.skipped, missing: item.missing })}
		</p>
	{/if}
	{#if item.notes}<p class="mt-2 whitespace-pre-line">{item.notes}</p>{/if}
	<div class="-ml-3 flex flex-wrap">
		<button class="button-quiet" aria-label="{m.edit()}: {item.name}" onclick={() => open(item.id)}>
			{m.edit()}
		</button>
		{#if item.endDate}
			<form method="POST" action="?/extend" {@attach enhance()}>
				<input type="hidden" name="id" value={item.id} />
				<button class="button-quiet" aria-label="{m.extend_day()}: {item.name}">
					{m.extend_day()}
				</button>
			</form>
		{/if}
	</div>
{/snippet}
