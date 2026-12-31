<script lang="ts">
	import { resolve } from '$app/paths';
	import cat from '#lib/assets/favicon.svg';

	let { photo, class: size = 'size-16' }: { photo?: string | null; class?: string } = $props();
</script>

<img
	src={photo ? resolve('/photos/[name]', { name: photo }) : cat}
	alt=""
	class={['flex-none rounded-full object-cover', size]}
/>
