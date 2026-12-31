<script lang="ts">
	import EmptyState from '#lib/components/EmptyState.svelte';
	import { m } from '#lib/paraglide/messages.js';
	import type { PageProps } from './$types';

	let { params }: PageProps = $props();

	const copy = {
		history: { title: m.nav_history, text: m.history_empty },
		charts: { title: m.nav_charts, text: m.charts_empty },
		treatments: { title: m.nav_treatments, text: m.treatments_empty }
	};
	const section = $derived(copy[params.section]);
</script>

<svelte:head><title>{section.title()} · {m.app_name()}</title></svelte:head>

<h1 class="text-3xl font-extrabold">{section.title()}</h1>
<EmptyState text={section.text()} />
