<script lang="ts">
	import type { Counter, CounterAction } from '#lib/domain/options.js';
	import { outbox } from '#lib/offline/outbox.svelte.js';
	import { m } from '#lib/paraglide/messages.js';
	import Icon from './Icon.svelte';

	type Props = { counter: Counter; label: string; date: string; value: number | null };
	let { counter, label, date, value: count }: Props = $props();

	const tap = (action: CounterAction) =>
		outbox.add({ date, action: 'count', fields: { counter, tap: action } });
</script>

<section aria-label={label} class="flex min-h-20 items-center gap-3 border-b border-line py-3">
	<span class="grid size-11 flex-none place-items-center rounded-full bg-soft text-accent">
		<Icon name={counter} class="size-6" />
	</span>
	<div class="flex-1">
		<h2 class="heading">{label}</h2>
		{#if count === null}
			<button
				class="-my-2 min-h-11 cursor-pointer text-left text-sm font-semibold text-accent"
				onclick={() => tap('none')}
			>
				{m.count_unknown()}
			</button>
		{:else}
			<p class="text-sm text-muted">{count ? m.count_recorded() : m.count_none()}</p>
		{/if}
	</div>
	<button
		class="round border border-line disabled:opacity-40"
		disabled={count === null}
		aria-label={m.count_remove({ what: label })}
		onclick={() => tap('remove')}
	>
		<Icon name="minus" />
	</button>
	<output class="min-w-8 text-center text-3xl font-extrabold tabular-nums">{count ?? '–'}</output>
	<button
		class="round bg-accent text-on-accent"
		aria-label={m.count_add({ what: label })}
		onclick={() => tap('add')}
	>
		<Icon name="plus" />
	</button>
</section>
