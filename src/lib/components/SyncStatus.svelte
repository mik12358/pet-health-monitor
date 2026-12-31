<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { onMount } from 'svelte';
	import { outbox } from '#lib/offline/outbox.svelte.js';
	import { m } from '#lib/paraglide/messages.js';

	const RETRY_MS = 30_000;
	const waiting = $derived(outbox.records.length);
	const isOffline = $derived(page.route.id === '/offline');

	onMount(() => {
		outbox.load();
		void outbox.send();
		const timer = setInterval(() => void outbox.send(), RETRY_MS);
		return () => clearInterval(timer);
	});
</script>

<svelte:window ononline={() => outbox.send()} />

<div aria-live="polite">
	{#if outbox.trouble === 'signed-out' && waiting}
		<p class="mb-6 rounded-2xl bg-ginger-soft px-4 py-3">
			<strong>{m.sync_waiting({ count: waiting })}</strong>
			<a class="font-semibold text-accent underline" href={resolve('/login')}>{m.sync_sign_in()}</a>
		</p>
	{:else if isOffline || (outbox.trouble && waiting)}
		<div class="mb-6 flex items-center gap-3 rounded-2xl bg-soft px-4 py-2">
			<p class="flex-1">
				<strong class="block">
					{outbox.trouble === 'server' ? m.sync_server() : m.sync_offline()}
				</strong>
				{waiting ? m.sync_waiting({ count: waiting }) : m.sync_explain()}
			</p>
			{#if isOffline && !(outbox.trouble && waiting)}
				<!-- A full load: it comes back here if there is still no answer. -->
				<a class="button-quiet" href={resolve('/')} data-sveltekit-reload>{m.sync_reconnect()}</a>
			{:else}
				<button class="button-quiet" onclick={() => outbox.send()}>{m.retry()}</button>
			{/if}
		</div>
	{/if}
</div>
{#if outbox.refused}
	<div role="alert" class="mb-6 flex items-center gap-3 rounded-2xl bg-ginger-soft px-4 py-2">
		<p class="flex-1"><strong class="block">{m.sync_refused()}</strong> {outbox.refused}</p>
		<button class="button-quiet" onclick={() => (outbox.refused = undefined)}>{m.close()}</button>
	</div>
{/if}
