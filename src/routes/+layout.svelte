<script lang="ts">
	import './layout.css';
	import favicon from '#lib/assets/favicon.svg';
	import Navigation from '#lib/components/Navigation.svelte';
	import { page } from '$app/state';
	import SyncStatus from '#lib/components/SyncStatus.svelte';
	import type { LayoutProps } from './$types';

	let { children, data }: LayoutProps = $props();
	const inside = $derived(!!data.user || page.route.id === '/offline');
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
</svelte:head>

<!-- Phone: content with a bar of tabs below. Computer: side menu and a wide content area. -->
<div class="flex min-h-dvh flex-col lg:flex-row-reverse">
	<main
		class="mx-auto w-full max-w-2xl flex-1 px-5 pt-[max(1.5rem,env(safe-area-inset-top))] pb-8 lg:max-w-6xl lg:px-10 lg:pt-10"
	>
		{#if inside}<SyncStatus />{/if}
		{@render children()}
	</main>
	{#if inside}<Navigation />{/if}
</div>
