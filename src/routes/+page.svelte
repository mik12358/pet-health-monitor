<script lang="ts">
	import cat from '#lib/assets/favicon.svg';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import { formatDate } from '#lib/domain/dates.js';
	import { m } from '#lib/paraglide/messages.js';
	import { getLocale } from '#lib/paraglide/runtime.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head><title>{m.nav_today()} · {m.app_name()}</title></svelte:head>

<header class="flex items-center gap-4">
	<img src={cat} alt="" class="size-16" />
	<div>
		<h1 class="text-3xl font-extrabold">{m.nav_today()}</h1>
		<p class="text-muted first-letter:uppercase">{formatDate(data.today, getLocale())}</p>
	</div>
</header>
<EmptyState text={m.today_empty()} />
