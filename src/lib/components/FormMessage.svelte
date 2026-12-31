<script lang="ts">
	let { message, good = false }: { message?: string; good?: boolean } = $props();
</script>

{#if message}
	<p
		role={good ? 'status' : 'alert'}
		class={['rounded-2xl px-4 py-3 font-semibold', good ? 'bg-soft' : 'bg-ginger-soft']}
	>
		{message}
	</p>
{/if}
