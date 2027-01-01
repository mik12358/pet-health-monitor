<script lang="ts">
	import { untrack } from 'svelte';
	import { enhance } from '$app/forms';
	import FormMessage from '#lib/components/FormMessage.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import TodayChoice from '#lib/components/TodayChoice.svelte';
	import Options from '#lib/components/Options.svelte';
	import { daysBetween } from '#lib/domain/cycle.js';
	import { addDays, isLocalDate } from '#lib/domain/dates.js';
	import { todayModes } from '#lib/domain/options.js';
	import { medicationLabels, todayModeLabels, todayModeTexts } from '#lib/labels.js';
	import { m } from '#lib/paraglide/messages.js';
	import { getLocale } from '#lib/paraglide/runtime.js';
	import type { PageProps } from './$types';

	type Data = PageProps['data'];
	type Props = {
		item?: Data['treatments'][number];
		medications: Data['medications'];
		today: string;
		message?: string;
		onclose: () => void;
	};
	let { item, medications, today, message, onclose }: Props = $props();
	const listId = $props.id();

	// The form keeps its own values from when it opens.
	const initial = untrack(() => item);
	let startDate = $state(initial?.startDate ?? untrack(() => today));
	let endDate = $state(initial?.endDate ?? '');
	let times = $state([...(initial?.times ?? ['08:00'])]);
	const lacksDose = !!initial && !initial.dose;
	const lacksTime = !!initial && !initial.times[0];
	const dose = initial?.dose
		? new Intl.NumberFormat(getLocale(), { maximumFractionDigits: 3, useGrouping: false }).format(
				initial.dose
			)
		: lacksDose
			? ''
			: '1';
	const isKept = $derived(!!item && item.taken + item.skipped > 0);

	// The length and the last day are two ways to write the same thing.
	const length = {
		get value() {
			const days =
				isLocalDate(startDate) && isLocalDate(endDate) ? daysBetween(startDate, endDate) + 1 : 0;
			return days > 0 ? days : null;
		},
		set value(days: number | null) {
			endDate = days && days > 0 && isLocalDate(startDate) ? addDays(startDate, days - 1) : '';
		}
	};
</script>

<form
	method="POST"
	action="?/save"
	class="flex flex-col gap-3 py-4"
	{@attach enhance(() => async ({ result, update }) => {
		await update({ reset: false });
		if (result.type === 'success') onclose();
	})}
>
	<input type="hidden" name="id" value={item?.id ?? ''} />
	<input type="hidden" name="times" value={times.join(',')} />
	<label class="label">
		{m.medicine_name()}
		<input
			class="field"
			name="name"
			list="{listId}-names"
			required
			maxlength="80"
			value={initial?.name ?? ''}
		/>
		<datalist id="{listId}-names">
			{#each new Set(medications.map((one) => one.name)) as name (name)}
				<option value={name}></option>
			{/each}
		</datalist>
	</label>
	{#if isKept}<p class="text-sm text-muted">{m.medicine_change_hint()}</p>{/if}
	<div class="grid grid-cols-3 gap-3">
		<label class="label">
			{m.dose()}
			<input
				class="field"
				name="dose"
				inputmode="decimal"
				required={!lacksDose}
				maxlength="8"
				value={dose}
			/>
		</label>
		<label class="label col-span-2">
			{m.unit()}
			<input
				class="field"
				name="unit"
				list="{listId}-units"
				required={!lacksDose}
				maxlength="30"
				value={initial?.unit ?? ''}
			/>
			<datalist id="{listId}-units">
				{#each m.unit_examples().split(', ') as unit (unit)}<option value={unit}></option>{/each}
			</datalist>
		</label>
	</div>
	{#if lacksDose || lacksTime}<p class="text-sm text-muted">{m.unstated_hint()}</p>{/if}
	<fieldset>
		<legend class="text-sm font-semibold">{m.dose_times()}</legend>
		<div class="mt-1 flex flex-wrap items-center gap-2">
			{#each times, index}
				<div class="flex items-center">
					<input
						class="field w-36"
						type="time"
						required={!lacksTime}
						aria-label={m.dose_time({ number: index + 1 })}
						bind:value={times[index]}
					/>
					{#if times.length > 1}
						<button
							type="button"
							class="round"
							aria-label={m.time_remove({ number: index + 1 })}
							onclick={() => times.splice(index, 1)}
						>
							<Icon name="minus" />
						</button>
					{/if}
				</div>
			{/each}
			{#if times.length < 12}
				<button type="button" class="button-quiet" onclick={() => times.push('20:00')}>
					<Icon name="plus" />{m.time_add()}
				</button>
			{/if}
		</div>
	</fieldset>
	<div class="grid grid-cols-2 items-end gap-3">
		<label class="label">
			{m.medicine_kind()}
			<select class="field" name="kind" value={initial?.kind ?? 'medicine'}>
				<Options labels={medicationLabels} />
			</select>
		</label>
		<label class="label">
			{m.every_days()}
			<input
				class="field"
				type="number"
				name="everyDays"
				min="1"
				max="365"
				required
				value={initial?.everyDays ?? 1}
			/>
		</label>
		<label class="label">
			{m.start_date()}
			<input class="field" type="date" name="startDate" required bind:value={startDate} />
		</label>
		<label class="label">
			{m.duration_days()}
			<input class="field" type="number" min="1" max="3650" bind:value={length.value} />
		</label>
		<label class="label">
			{m.end_date()}
			<input class="field" type="date" name="endDate" min={startDate} bind:value={endDate} />
		</label>
	</div>
	<p class="text-sm text-muted">{m.no_end_hint()}</p>
	<TodayChoice
		name="inToday"
		value={initial?.inToday ?? 'selected'}
		choices={todayModes.map((value) => ({
			value,
			label: todayModeLabels[value](),
			text: todayModeTexts[value]()
		}))}
	/>
	<label class="label">
		{m.notes()}
		<textarea class="field" name="notes" rows="2" maxlength="2000" value={initial?.notes ?? ''}
		></textarea>
	</label>
	<FormMessage {message} />
	<div class="flex gap-2">
		<button class="button">{m.save()}</button>
		<button type="button" class="button-quiet" onclick={onclose}>{m.cancel()}</button>
		{#if item && !isKept}
			<button class="button-quiet ml-auto" formaction="?/remove" formnovalidate>
				{m.remove()}
			</button>
		{/if}
	</div>
</form>
