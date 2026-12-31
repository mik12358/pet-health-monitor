<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { onMount } from 'svelte';
	import TodayView from '#lib/components/TodayView.svelte';
	import { localDate } from '#lib/domain/dates.js';
	import { isReachable } from '#lib/offline/outbox.svelte.js';
	import { readSnapshot } from '#lib/offline/snapshot.js';
	import { m } from '#lib/paraglide/messages.js';

	// Only the browser has the copy, so the page that comes from the server is empty.
	let ready = $state(false);
	let snapshot = $state.raw<ReturnType<typeof readSnapshot>>(null);

	const today = $derived(snapshot ? localDate(new Date(), snapshot.timeZone) : '');
	const asked = $derived(ready ? page.url.searchParams.get('date') : null);
	const day = $derived(snapshot?.days[asked && asked < today ? asked : today]);

	onMount(async () => {
		snapshot = readSnapshot();
		ready = true;
		if (await isReachable()) {
			// eslint-disable-next-line svelte/no-navigation-without-resolve -- resolved, with the same day
			await goto(`${resolve('/')}${location.search}`, { replace: true });
		}
	});
</script>

<svelte:head><title>{m.nav_today()} · {m.app_name()}</title></svelte:head>

{#if ready}
	{#if snapshot && day}
		<TodayView {day} {today} pet={snapshot.pet} foods={snapshot.foods} offline />
	{:else}
		<h1 class="title">{m.nav_today()}</h1>
		<p class="mt-4">{snapshot ? m.offline_no_day() : m.offline_no_copy()}</p>
		{#if snapshot && asked}
			<a class="button-quiet mt-2 -ml-3" href={resolve('/offline')}>{m.back_today()}</a>
		{/if}
	{/if}
{/if}
