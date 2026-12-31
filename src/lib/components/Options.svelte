<script lang="ts">
	let { labels, none }: { labels: Record<string, () => string>; none?: string } = $props();
</script>

{#if none !== undefined}<option value="">{none}</option>{/if}
{#each Object.entries(labels) as [value, label] (value)}
	<option {value}>{label()}</option>
{/each}
