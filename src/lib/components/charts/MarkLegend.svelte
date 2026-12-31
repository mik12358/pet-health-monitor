<script lang="ts">
	import { marks } from './marks.js';
</script>

<ul class="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
	{#each Object.values(marks) as mark (mark.label)}
		<li class="flex items-center gap-2">
			<span
				aria-hidden="true"
				class={[
					'grid size-4 place-items-center rounded text-xs leading-none font-bold',
					mark.class
				]}
			>
				{mark.symbol}
			</span>{mark.label()}
		</li>
	{/each}
</ul>
