<script lang="ts">
	import { resolve } from '$app/paths';
	import { formatMonth, type Month } from '#lib/domain/months.js';
	import { m } from '#lib/paraglide/messages.js';
	import { getLocale } from '#lib/paraglide/runtime.js';

	/** The months that hold something, oldest first. */
	let { months }: { months: Month[] } = $props();

	const locale = getLocale();
	let language = $state<string>(locale);
	// The latest month until the person chooses.
	let picked = $state<Month[]>();
	const chosen = $derived(picked ?? months.slice(-1));
	const years = $derived([...new Set(months.map((month) => month.slice(0, 4)))].reverse());
	const all = $derived(chosen.length === months.length);
	const query = $derived(
		[`language=${language}`, ...chosen.map((month) => `month=${month}`)].join('&')
	);

	const monthName = (month: Month) => formatMonth(month, locale).replace(/\s*\d{4}$/, '');
	const toggle = (month: Month) =>
		(picked = months.filter((one) => chosen.includes(one) !== (one === month)));
</script>

<section class="mt-6">
	<h2 class="heading">{m.pdf_title()}</h2>
	<p class="mt-1 max-w-xl">{m.pdf_text()}</p>
	{#if months.length}
		<fieldset class="mt-4">
			<legend class="text-sm font-semibold">{m.pdf_months()}</legend>
			{#each years as year (year)}
				<div class="mt-2 flex flex-wrap items-center gap-2">
					<span class="w-12 font-semibold text-muted">{year}</span>
					{#each months.filter((month) => month.startsWith(year)) as month (month)}
						{const active = $derived(chosen.includes(month))}
						<button
							type="button"
							aria-pressed={active}
							aria-label={formatMonth(month, locale)}
							class={['chip', active && 'border-accent bg-soft text-accent']}
							onclick={() => toggle(month)}
						>
							{monthName(month)}
						</button>
					{/each}
				</div>
			{/each}
			{#if months.length > 1}
				<button
					type="button"
					class="button-quiet mt-1 -ml-3"
					onclick={() => (picked = all ? [] : months)}
				>
					{all ? m.pdf_select_none() : m.pdf_select_all()}
				</button>
			{/if}
		</fieldset>
		<div class="mt-3 flex flex-wrap items-end gap-3">
			<label class="label w-40">
				{m.language()}
				<select class="field" bind:value={language}>
					<option value="it">{m.language_it()}</option>
					<option value="en">{m.language_en()}</option>
				</select>
			</label>
			{#if chosen.length}
				<a
					class="button"
					href="{resolve('/settings/export/[file]', { file: 'report.pdf' })}?{query}"
					download
				>
					{m.pdf_download()}
				</a>
			{:else}
				<p class="flex min-h-12 items-center text-muted" role="status">{m.pdf_choose()}</p>
			{/if}
		</div>
	{:else}
		<p class="mt-2 text-muted">{m.pdf_empty()}</p>
	{/if}
</section>
