<script lang="ts">
	import { afterNavigate, goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { onMount } from 'svelte';
	import TodayView from '#lib/components/TodayView.svelte';
	import { localDate } from '#lib/domain/dates.js';
	import { isReachable } from '#lib/offline/outbox.svelte.js';
	import { readSnapshot } from '#lib/offline/snapshot.js';
	import { watchDay } from '#lib/offline/watch-day.js';
	import { m } from '#lib/paraglide/messages.js';

	// Only the browser has the copy, so the page that comes from the server is empty.
	let ready = $state(false);
	let snapshot = $state.raw<ReturnType<typeof readSnapshot>>(null);

	let today = $state('');
	const asked = $derived(ready ? page.url.searchParams.get('date') : null);
	const day = $derived(snapshot?.days[asked && asked < today ? asked : today]);

	// Read again for each day, because records that were sent meanwhile have updated it.
	afterNavigate(() => {
		snapshot = readSnapshot();
		today = snapshot ? localDate(new Date(), snapshot.timeZone) : '';
		ready = true;
	});
	onMount(() => {
		const { timeZone } = readSnapshot() ?? {};
		if (timeZone) return watchDay(timeZone, (date) => (today = date));
	});
	onMount(async () => {
		if (await isReachable()) {
			// eslint-disable-next-line svelte/no-navigation-without-resolve -- resolved, with the same day
			await goto(`${resolve('/')}${location.search}`, { replace: true });
		}
	});
</script>

<svelte:head><title>{m.nav_today()} · {m.app_name()}</title></svelte:head>

{#if ready}
	{#if snapshot && day}
		{#key day.date}
			<TodayView {day} {today} pet={snapshot.pet} foods={snapshot.foods} offline />
		{/key}
	{:else}
		<h1 class="title">{m.nav_today()}</h1>
		<p class="mt-4">{snapshot ? m.offline_no_day() : m.offline_no_copy()}</p>
		{#if snapshot && asked}
			<a class="button-quiet mt-2 -ml-3" href={resolve('/offline')}>{m.back_today()}</a>
		{/if}
	{/if}
{/if}
