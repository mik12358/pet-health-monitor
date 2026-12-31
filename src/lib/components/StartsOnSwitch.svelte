<script lang="ts">
	import { enhance } from '$app/forms';
	import { m } from '#lib/paraglide/messages.js';

	type Props = { item: { id: string; startsOn: boolean }; name: string; type?: string };
	let { item, name, type }: Props = $props();
</script>

<form method="POST" action="?/startsOn" {@attach enhance()}>
	<input type="hidden" name="id" value={item.id} />
	{#if type}<input type="hidden" name="type" value={type} />{/if}
	<input type="hidden" name="startsOn" value={String(!item.startsOn)} />
	<button
		role="switch"
		aria-checked={item.startsOn}
		aria-label="{m.starts_on()}: {name}"
		class="flex min-h-11 cursor-pointer items-center gap-2 text-sm font-semibold text-muted"
	>
		{item.startsOn ? m.state_on() : m.state_off()}
		<span
			class={[
				'flex h-8 w-13 rounded-full p-1 transition-colors motion-reduce:transition-none',
				item.startsOn ? 'justify-end bg-accent' : 'bg-muted'
			]}
		>
			<span class="size-6 rounded-full bg-bg"></span>
		</span>
	</button>
</form>
