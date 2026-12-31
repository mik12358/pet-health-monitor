<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import SettingsHeader from '#lib/components/SettingsHeader.svelte';
	import { addDays } from '#lib/domain/dates.js';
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
	const periods = $derived([
		...[30, 90, 365].map((days) => ({
			label: m.export_days({ days }),
			start: addDays(options.today, 1 - days)
		})),
		{ label: m.export_all(), start: options.first }
	]);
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

	let form: HTMLFormElement;
	let text: HTMLTextAreaElement;
	let copied = $state(false);

	const update = () => form.requestSubmit();
	function choose(start: string) {
		const params = new FormData(form);
		params.set('start', start);
		params.set('end', options.today);
		const next = [...params]
			.map(([name, value]) => `${name}=${typeof value === 'string' ? value : ''}`)
			.join('&');
		void goto(`${resolve('/settings/export')}?${next}`, { replace: true, reset: false });
	}
	async function copy() {
		// The clipboard interface does not exist over plain HTTP, so select the text and copy that.
		if (navigator.clipboard) await navigator.clipboard.writeText(data.markdown);
		else {
			text.select();
			document.execCommand('copy');
		}
		copied = true;
		setTimeout(() => (copied = false), 2500);
	}
</script>

<SettingsHeader title={m.data_export()} />

<p class="mt-4 max-w-xl">{m.export_text()}</p>

<div class="mt-6 grid gap-8 lg:grid-cols-[20rem_1fr] lg:gap-12">
	<div class="flex flex-col gap-8">
		<form
			bind:this={form}
			class="flex flex-col gap-4"
			data-sveltekit-reset="false"
			data-sveltekit-replacestate
		>
			<div class="flex flex-wrap gap-2">
				{#each periods as period (period.label)}
					{@render chip(
						period.label,
						options.start === period.start && options.end === options.today,
						() => choose(period.start)
					)}
				{/each}
			</div>
			<div class="grid grid-cols-2 gap-3">
				<label class="label">
					{m.export_start()}
					<input
						class="field"
						type="date"
						name="start"
						required
						value={options.start}
						onchange={update}
					/>
				</label>
				<label class="label">
					{m.export_end()}
					<input
						class="field"
						type="date"
						name="end"
						required
						value={options.end}
						onchange={update}
					/>
				</label>
			</div>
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
		</form>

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

{#snippet chip(label: string, active: boolean, onclick: () => void)}
	<button
		type="button"
		aria-pressed={active}
		class={['chip', active && 'border-accent bg-soft text-accent']}
		{onclick}
	>
		{label}
	</button>
{/snippet}
