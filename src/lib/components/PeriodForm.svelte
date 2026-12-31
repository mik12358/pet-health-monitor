<script lang="ts">
	import type { Snippet } from 'svelte';
	import { addDays } from '#lib/domain/dates.js';
	import { m } from '#lib/paraglide/messages.js';

	type Props = {
		period: { start: string; end: string; first: string; today: string };
		/** Lengths in days, offered next to the whole history. */
		lengths: number[];
		/** The period and any other choice below it on one row, where there is room. */
		wide?: boolean;
		children?: Snippet<[() => void]>;
	};
	let { period, lengths, wide = false, children }: Props = $props();

	let form: HTMLFormElement;
	let start: HTMLInputElement;
	let end: HTMLInputElement;

	const choices = $derived([
		...lengths.map((days) => ({
			label: m.export_days({ days }),
			start: addDays(period.today, 1 - days)
		})),
		{ label: m.export_all(), start: period.first }
	]);
	// A half-typed date is not sent.
	const update = () => form.checkValidity() && form.requestSubmit();
	function choose(date: string) {
		start.value = date;
		end.value = period.today;
		form.requestSubmit();
	}
</script>

<form
	bind:this={form}
	class={['flex flex-col gap-4', wide && 'lg:flex-row lg:items-end']}
	data-sveltekit-reset="false"
	data-sveltekit-replacestate
>
	<div class="flex flex-wrap gap-2" role="group" aria-label={m.period()}>
		{#each choices as choice (choice.label)}
			{const active = $derived(period.start === choice.start && period.end === period.today)}
			<button
				type="button"
				aria-pressed={active}
				class={['chip', active && 'border-accent bg-soft text-accent']}
				onclick={() => choose(choice.start)}
			>
				{choice.label}
			</button>
		{/each}
	</div>
	<div class="grid grid-cols-2 gap-3">
		<label class="label">
			{m.export_start()}
			<input
				bind:this={start}
				class="field"
				type="date"
				name="start"
				required
				min="1990-01-01"
				max={period.today}
				value={period.start}
				onchange={update}
			/>
		</label>
		<label class="label">
			{m.export_end()}
			<input
				bind:this={end}
				class="field"
				type="date"
				name="end"
				required
				max={period.today}
				value={period.end}
				onchange={update}
			/>
		</label>
	</div>
	{@render children?.(update)}
</form>
