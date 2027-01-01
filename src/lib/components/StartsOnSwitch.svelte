<script lang="ts">
	import { enhance } from '$app/forms';
	import { m } from '#lib/paraglide/messages.js';

	type Props = { item: { id: string; startsOn: boolean }; name: string; type: 'meal' | 'note' };
	let { item, name, type }: Props = $props();
	const labels = $derived(
		type === 'meal'
			? { on: m.food_selected(), off: m.food_to_confirm() }
			: { on: m.note_selected(), off: m.note_to_confirm() }
	);
</script>

<form method="POST" action="?/startsOn" {@attach enhance()}>
	<input type="hidden" name="id" value={item.id} />
	<input type="hidden" name="type" value={type} />
	<input type="hidden" name="startsOn" value={String(!item.startsOn)} />
	<button
		role="switch"
		aria-checked={item.startsOn}
		aria-label="{labels.on}: {name}"
		class="flex min-h-11 cursor-pointer items-center gap-2 text-sm font-semibold text-muted"
	>
		{item.startsOn ? labels.on : labels.off}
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
