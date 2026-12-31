<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import { onMount } from 'svelte';
	import TodayView from '#lib/components/TodayView.svelte';
	import { isReachable, outbox } from '#lib/offline/outbox.svelte.js';
	import { updateSnapshot } from '#lib/offline/snapshot.js';
	import { m } from '#lib/paraglide/messages.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	/** Shows what other devices have saved. Without an answer from the server the page stays as it is. */
	async function refresh() {
		if (document.visibilityState !== 'visible') return;
		await outbox.send();
		if (outbox.records.length || !(await isReachable())) return;
		await invalidateAll();
		await updateSnapshot();
	}
	onMount(() => void outbox.send().then(updateSnapshot));
</script>

<svelte:head><title>{m.nav_today()} · {m.app_name()}</title></svelte:head>
<svelte:document onvisibilitychange={refresh} />

<TodayView {...data} problem={form ?? undefined} />
