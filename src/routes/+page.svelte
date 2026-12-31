<script lang="ts">
	import { goto, invalidateAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { onMount } from 'svelte';
	import TodayView from '#lib/components/TodayView.svelte';
	import { isReachable, outbox } from '#lib/offline/outbox.svelte.js';
	import { updateSnapshot } from '#lib/offline/snapshot.js';
	import { watchDay } from '#lib/offline/watch-day.js';
	import { m } from '#lib/paraglide/messages.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	let today = $derived(data.today);

	/** Shows what other devices have saved. Without an answer from the server the page stays as it is. */
	async function refresh() {
		if (document.visibilityState !== 'visible') return true;
		await outbox.send();
		if (!(await isReachable())) return false;
		if (outbox.records.length) return true;
		await invalidateAll();
		await updateSnapshot();
		return true;
	}
	async function startNewDay(date: string) {
		today = date; // at once, so that nothing is recorded on yesterday by mistake
		if ((await refresh()) || !navigator.serviceWorker?.controller) return;
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- resolved, with the same day
		await goto(`${resolve('/offline')}${location.search}`);
	}
	onMount(() => {
		void outbox.send().then(updateSnapshot);
		return watchDay(data.timeZone, (date) => void startNewDay(date));
	});
</script>

<svelte:head><title>{m.nav_today()} · {m.app_name()}</title></svelte:head>
<svelte:document onvisibilitychange={() => void refresh()} />

{#key data.day.date}
	<TodayView {...data} {today} problem={form ?? undefined} />
{/key}
