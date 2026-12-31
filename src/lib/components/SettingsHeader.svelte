<script lang="ts">
	import { resolve } from '$app/paths';
	import { m } from '#lib/paraglide/messages.js';
	import Icon from './Icon.svelte';

	let { title }: { title: string } = $props();
</script>

<svelte:head><title>{title} · {m.app_name()}</title></svelte:head>

<header class="flex items-center gap-3">
	<a href={resolve('/settings')} class="round bg-soft" aria-label={m.nav_settings()}>
		<Icon name="left" />
	</a>
	<h1 class="title">{title}</h1>
</header>
