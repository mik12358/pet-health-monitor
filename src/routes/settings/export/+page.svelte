<script lang="ts">
	import { resolve } from '$app/paths';
	import PdfForm from './PdfForm.svelte';
	import PeriodForm from '#lib/components/PeriodForm.svelte';
	import SettingsHeader from '#lib/components/SettingsHeader.svelte';
	import { m } from '#lib/paraglide/messages.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const options = $derived(data.options);
	const sectionLabels = {
		profile: m.section_profile,
		treatments: m.section_treatments,
		summary: m.section_summary,
		diary: m.section_diary
	};
	const query = $derived(
		[
			['start', options.start],
			['end', options.end],
			['language', options.language],
			...options.sections.map((section) => ['section', section])
		]
			.map(([name, value]) => `${name}=${value}`)
			.join('&')
	);

	let text: HTMLTextAreaElement;
	let copied = $state(false);

	async function copy() {
		// The clipboard interface does not exist over plain HTTP, and a browser can refuse it.
		try {
			await navigator.clipboard.writeText(data.markdown);
		} catch {
			text.select();
			if (!document.execCommand('copy')) return;
		}
		copied = true;
		setTimeout(() => (copied = false), 2500);
	}
</script>

<SettingsHeader title={m.data_export()} />

<PdfForm months={data.months} />

<h2 class="heading mt-12">{m.text_title()}</h2>
<p class="mt-1 max-w-xl">{m.export_text()}</p>

<div class="mt-6 grid gap-8 lg:grid-cols-[20rem_1fr] lg:gap-12">
	<div class="flex flex-col gap-8">
		<PeriodForm period={options} lengths={[30, 90, 365]}>
			{#snippet children(update)}
				<label class="label">
					{m.language()}
					<select class="field" name="language" value={options.language} onchange={update}>
						<option value="it">{m.language_it()}</option>
						<option value="en">{m.language_en()}</option>
					</select>
				</label>
				<fieldset>
					<legend class="text-sm font-semibold">{m.export_sections()}</legend>
					{#each data.sections as section (section)}
						<label class="flex min-h-11 items-center gap-3">
							<input
								type="checkbox"
								class="size-5 accent-accent"
								name="section"
								value={section}
								checked={options.sections.includes(section)}
								onchange={update}
							/>
							{sectionLabels[section]()}
						</label>
					{/each}
				</fieldset>
			{/snippet}
		</PeriodForm>

		<section>
			<h2 class="heading">{m.export_other()}</h2>
			<ul>
				<li>
					<a
						class="button-quiet -ml-3"
						href={resolve('/settings/export/[file]', { file: 'days.csv' })}
						download
					>
						{m.export_csv()}
					</a>
				</li>
				<li>
					<a
						class="button-quiet -ml-3"
						href={resolve('/settings/export/[file]', { file: 'data.json' })}
						download
					>
						{m.export_json()}
					</a>
				</li>
			</ul>
			<p class="text-sm text-muted">{m.export_other_text()}</p>
		</section>
	</div>

	<section class="flex flex-col gap-3">
		<div class="flex flex-wrap gap-2">
			<a
				class="button"
				href="{resolve('/settings/export/[file]', { file: 'record.md' })}?{query}"
				download
			>
				{m.export_download()}
			</a>
			<button class="button-quiet" onclick={copy}>
				<span aria-live="polite">{copied ? m.export_copied() : m.export_copy()}</span>
			</button>
		</div>
		<textarea
			bind:this={text}
			class="field h-[60vh] font-mono text-sm! whitespace-pre"
			readonly
			aria-label={m.export_result()}
			value={data.markdown}></textarea>
	</section>
</div>
