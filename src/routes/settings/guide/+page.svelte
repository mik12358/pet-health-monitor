<script lang="ts">
	import SettingsHeader from '#lib/components/SettingsHeader.svelte';
	import { guide } from '#lib/guide.js';
	import { m } from '#lib/paraglide/messages.js';
	import { getLocale } from '#lib/paraglide/runtime.js';
</script>

<SettingsHeader title={m.guide()} />

<div class="mt-4 grid max-w-4xl gap-8 lg:grid-cols-2 lg:gap-12">
	{#each guide[getLocale()] as section (section.title)}
		<section>
			<h2 class="heading">{section.title}</h2>
			<ul class="mt-2 list-disc space-y-2 pl-5">
				{#each section.points as point (point)}<li>{point}</li>{/each}
			</ul>
		</section>
	{/each}
</div>
