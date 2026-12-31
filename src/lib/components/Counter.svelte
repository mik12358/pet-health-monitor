<script lang="ts">
	import { resolve } from '$app/paths';
	import { applyCount, type Counter, type CounterAction } from '#lib/domain/options.js';
	import { m } from '#lib/paraglide/messages.js';
	import Icon from './Icon.svelte';

	type Props = { counter: Counter; label: string; date: string; value: number | null };
	let { counter, label, date, value }: Props = $props();

	let saved = $derived(value);
	let waiting = $state<{ id: string; action: CounterAction }[]>([]);
	let failed = $state(false);
	let sending = false;
	const count = $derived(waiting.reduce((n, tap) => applyCount(n, tap.action), saved));

	// randomUUID does not exist over plain HTTP on the local network.
	const newId = () =>
		Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) =>
			byte.toString(16).padStart(2, '0')
		).join('');

	function tap(action: CounterAction) {
		waiting.push({ id: newId(), action });
		void send();
	}

	/** Sends taps one at a time, in order. Each has an id, so sending it again never counts twice. */
	async function send() {
		if (sending) return;
		sending = true;
		failed = false;
		try {
			while (waiting.length) {
				const response = await fetch(resolve('/api/count'), {
					method: 'POST',
					headers: { 'content-type': 'application/json' },
					body: JSON.stringify({ date, counter, ...waiting[0] })
				});
				if (response.status === 401) return location.reload();
				if (!response.ok) throw new Error(String(response.status));
				const result = (await response.json()) as { count: number | null };
				waiting.shift();
				saved = result.count;
			}
		} catch {
			failed = true;
		} finally {
			sending = false;
		}
	}
</script>

<section aria-label={label} class="flex min-h-20 items-center gap-3 border-b border-line py-3">
	<span class="grid size-11 flex-none place-items-center rounded-full bg-soft text-accent">
		<Icon name={counter} class="size-6" />
	</span>
	<div class="flex-1">
		<h2 class="heading">{label}</h2>
		{#if failed}
			<button class="flex min-h-11 cursor-pointer items-center gap-2 font-semibold" onclick={send}>
				<span role="alert" class="text-ginger">{m.error_count()}</span>
				<span class="text-accent">{m.retry()}</span>
			</button>
		{:else if count === null}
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
