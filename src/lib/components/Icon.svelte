<script lang="ts">
	type Name =
		| 'today'
		| 'history'
		| 'charts'
		| 'treatments'
		| 'settings'
		| 'plus'
		| 'minus'
		| 'left'
		| 'right'
		| 'check'
		| 'pee'
		| 'poop';
	let { name, class: size = 'size-5' }: { name: Name; class?: string } = $props();
</script>

<svg
	aria-hidden="true"
	class={size}
	viewBox="0 0 24 24"
	fill="none"
	stroke="currentColor"
	stroke-width={name === 'check' ? 3 : 1.8}
	stroke-linecap="round"
	stroke-linejoin="round"
>
	{#if name === 'today'}<path d="M4 6h16v14H4zM4 10h16M8 3v4M16 3v4" />
	{:else if name === 'history'}<path d="M4 6h16M4 12h16M4 18h10" />
	{:else if name === 'charts'}<path d="M4 20V11M10 20V4M16 20v-7M21 20H3" />
	{:else if name === 'treatments'}<path
			d="M10.5 20.5a5 5 0 0 1-7-7l10-10a5 5 0 0 1 7 7zM8.5 8.5l7 7"
		/>
	{:else if name === 'settings'}<path d="M4 7h10M18 7h2M4 17h2M10 17h10" /><circle
			cx="16"
			cy="7"
			r="2"
		/><circle cx="8" cy="17" r="2" />
	{:else if name === 'plus'}<path d="M12 5v14M5 12h14" />
	{:else if name === 'minus'}<path d="M5 12h14" />
	{:else if name === 'left'}<path d="M15 5l-7 7 7 7" />
	{:else if name === 'right'}<path d="M9 5l7 7-7 7" />
	{:else if name === 'check'}<path d="M5 12.5l4.5 4.5L19 7.5" />
	{:else if name === 'pee'}<path
			d="M12 3.5c3.5 4.2 6 7.2 6 10.5a6 6 0 0 1-12 0c0-3.300 2.500-6.300 6-10.500z"
		/>
	{:else if name === 'poop'}<path
			d="M10.500 9c-1.500-2 .5-3.500 1.500-5.500 2 1.500 2.500 3.500 1.500 5.500M8.500 13.500a2.250 2.250 0 0 1 0-4.500h7a2.250 2.250 0 0 1 0 4.500M6.500 19.500a3 3 0 0 1 0-6h11a3 3 0 0 1 0 6z"
		/>
	{/if}
</svg>
