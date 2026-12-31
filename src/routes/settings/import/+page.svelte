<script lang="ts">
	import { enhance, type SubmitFunction } from '$app/forms';
	import { resolve } from '$app/paths';
	import FormMessage from '#lib/components/FormMessage.svelte';
	import Options from '#lib/components/Options.svelte';
	import SettingsHeader from '#lib/components/SettingsHeader.svelte';
	import { formatShortDate } from '#lib/domain/dates.js';
	import { formatWeight } from '#lib/domain/weight.js';
	import { episodeLabels, fieldLabels, labelOf, problemLabels } from '#lib/labels.js';
	import { m } from '#lib/paraglide/messages.js';
	import { getLocale } from '#lib/paraglide/runtime.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const locale = getLocale();
	const date = (value: string) => formatShortDate(value, locale);
	const preview = $derived(form && 'preview' in form ? form.preview : undefined);
	const message = $derived(form && 'message' in form ? form.message : undefined);
	const done = $derived(form && 'done' in form ? form.done : undefined);

	let failed = $state(false);
	let busy = $state(false);
	let element = $state<HTMLFormElement>();
	// Another file or sheet has other columns, so the choices made for the previous one are dropped.
	let forget = false;

	const send: SubmitFunction = ({ formData }) => {
		if (forget) {
			for (const name of [...formData.keys()]) {
				if (name.startsWith('column-') || name === 'order') formData.delete(name);
			}
		}
		forget = false;
		busy = true;
		return async ({ result, update }) => {
			busy = false;
			failed = result.type === 'error';
			if (!failed) await update({ reset: result.type === 'success' && !!result.data?.done });
		};
	};
	function refresh(startOver = false) {
		forget = startOver;
		element?.requestSubmit();
	}
</script>

<SettingsHeader title={m.data_import()} />

<div class="mt-4 flex flex-col gap-6">
	<div class="max-w-xl">
		<p>{m.import_text()}</p>
		<a
			class="button-quiet -ml-3"
			href={resolve('/settings/export/[file]', { file: 'template.csv' })}
			download
		>
			{m.import_template()}
		</a>
	</div>

	{#if done}<FormMessage good message={done} />{/if}

	<form
		bind:this={element}
		method="POST"
		action="?/preview"
		enctype="multipart/form-data"
		class="flex flex-col gap-8"
		aria-busy={busy}
		{@attach enhance(send)}
	>
		<label class="label max-w-xl">
			{m.import_choose()}
			<input
				class="field py-3 file:mr-3 file:font-semibold file:text-accent"
				type="file"
				name="file"
				required
				accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
				onchange={() => refresh(true)}
			/>
		</label>
		<FormMessage message={failed ? m.import_failed() : message} />

		{#if preview}
			{#if preview.sheets.length > 1}
				<label class="label max-w-xl">
					{m.import_sheet()}
					<select class="field" name="sheet" value={preview.sheet} onchange={() => refresh(true)}>
						{#each preview.sheets as sheet, index (index)}
							<option value={index}>{sheet}</option>
						{/each}
					</select>
				</label>
			{/if}

			<section>
				<h2 class="heading">{m.import_columns()}</h2>
				<div class="mt-3 grid gap-x-8 gap-y-4 lg:grid-cols-3">
					{#each preview.columns as column, index (index)}
						<label class="label min-w-0">
							{column.header}
							<select
								class="field"
								name="column-{index}"
								value={column.field}
								onchange={() => refresh()}
							>
								<Options labels={fieldLabels} />
							</select>
							<span class="truncate font-normal text-muted">
								{m.import_example({ text: column.example || '–' })}
							</span>
						</label>
					{/each}
				</div>
			</section>

			<div class="grid max-w-3xl gap-6 lg:grid-cols-2">
				<label class="label self-start">
					{m.import_order()}
					<select class="field" name="order" value={preview.order} onchange={() => refresh()}>
						<Options labels={{ dmy: m.import_order_dmy, mdy: m.import_order_mdy }} />
					</select>
				</label>
				<label class="label self-start">
					{m.import_policy()}
					<select class="field" name="policy" value={preview.policy} onchange={() => refresh()}>
						<Options
							labels={{
								skip: m.import_policy_skip,
								complete: m.import_policy_complete,
								replace: m.import_policy_replace
							}}
						/>
					</select>
				</label>
			</div>

			<section class="flex flex-col gap-4">
				<h2 class="heading">{m.import_preview()}</h2>
				{#if preview.total}
					<div>
						<p>
							{m.import_found({
								days: preview.total,
								start: date(preview.start),
								end: date(preview.end)
							})}
						</p>
						{#if preview.existing}<p>{m.import_existing({ days: preview.existing })}</p>{/if}
						{#if preview.mergedRows}<p>{m.import_merged({ rows: preview.mergedRows })}</p>{/if}
					</div>
				{:else}
					<FormMessage message={m.import_nothing()} />
				{/if}

				{#if preview.newTreatments.length || preview.knownTreatments.length || preview.daysWithoutDoses}
					<div>
						<h3 class="font-semibold">{m.nav_treatments()}</h3>
						<ul>
							{#each preview.newTreatments as one, index (index)}
								<li>
									{m.import_treatment({
										name: one.name,
										dates: one.endDate
											? m.cycle_dates({ start: date(one.startDate), end: date(one.endDate) })
											: m.cycle_since({ start: date(one.startDate) }),
										doses: one.doses
									})}
								</li>
							{/each}
							{#each preview.knownTreatments as one, index (index)}
								<li>{m.import_treatment_known(one)}</li>
							{/each}
						</ul>
						{#if preview.daysWithoutDoses}
							<p class="mt-2 rounded-2xl bg-ginger-soft p-4">
								{m.import_doses_left_out({ days: preview.daysWithoutDoses })}
							</p>
						{/if}
					</div>
				{/if}

				{#if preview.problemRows}
					<div class="rounded-2xl bg-ginger-soft p-4">
						<p class="font-semibold">{m.import_problems({ rows: preview.problemRows })}</p>
						<ul class="mt-2 text-sm">
							{#each preview.problems as problem, index (index)}
								<li>
									{m.import_problem({
										row: problem.row,
										header: problem.header,
										reason: problemLabels[problem.reason]()
									})}{#if problem.value}, “{problem.value}”{/if}
								</li>
							{/each}
						</ul>
						{#if preview.moreProblems}
							<p class="mt-1 text-sm">
								{m.import_more({ count: preview.moreProblems })}
							</p>
						{/if}
					</div>
				{/if}

				{#if preview.days.length}
					<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
					<div class="overflow-x-auto" tabindex="0" role="region" aria-label={m.import_preview()}>
						<table class="w-full text-left text-sm">
							<caption class="pb-2 text-left text-muted">
								{m.import_first_days({ count: preview.days.length })}
							</caption>
							<thead>
								<tr class="border-b border-line">
									{#each [m.field_date(), m.pee(), m.poop(), m.weight(), m.food(), m.medicines(), m.episodes(), m.notes()] as title (title)}
										<th class="py-2 pr-4 font-semibold">{title}</th>
									{/each}
								</tr>
							</thead>
							<tbody>
								{#each preview.days as day (day.date)}
									<tr class="border-b border-line align-top">
										<td class="py-2 pr-4 whitespace-nowrap">{date(day.date)}</td>
										<td class="py-2 pr-4">{day.pee ?? '–'}</td>
										<td class="py-2 pr-4">{day.poop ?? '–'}</td>
										<td class="py-2 pr-4">{day.weight ? formatWeight(day.weight, locale) : '–'}</td>
										<td class="py-2 pr-4">
											{day.meals
												.map((one) =>
													one.grams === null ? one.food : `${one.food} ${one.grams} g`
												)
												.join(', ') || '–'}
										</td>
										<td class="py-2 pr-4">{day.doses.map((one) => one.name).join(', ') || '–'}</td>
										<td class="py-2 pr-4">
											{day.episodes.map((one) => labelOf(episodeLabels, one.type)).join(', ') ||
												'–'}
										</td>
										<td class="min-w-40 py-2">{day.notes.join(' / ') || '–'}</td>
									</tr>
								{/each}
							</tbody>
						</table>
					</div>
				{/if}
				{#if preview.toSave}
					<button class="button self-start" formaction="?/import" disabled={busy}>
						{m.import_save({ days: preview.toSave })}
					</button>
				{/if}
			</section>
		{/if}
	</form>

	{#if data.imports.length}
		<section class="max-w-xl">
			<h2 class="heading">{m.import_past()}</h2>
			<ul>
				{#each data.imports as item (item.id)}
					<li class="flex min-h-16 items-center gap-3 border-b border-line py-2">
						<div class="min-w-0 flex-1">
							<p class="truncate font-semibold">{item.fileName}</p>
							<p class="text-sm text-muted">
								{item.createdAt.toLocaleDateString(locale, { dateStyle: 'medium' })},
								{m.import_past_days({ days: item.days })}
							</p>
						</div>
						{#if item.revertedAt}
							<span class="text-sm text-muted">{m.import_undone_short()}</span>
						{:else if item.id === data.undoable}
							<form method="POST" action="?/undo" {@attach enhance()}>
								<input type="hidden" name="id" value={item.id} />
								<button class="button-quiet">{m.import_undo()}</button>
							</form>
						{/if}
					</li>
				{/each}
			</ul>
		</section>
	{/if}
</div>
