<script lang="ts">
	import { enhance } from '$app/forms';
	import FormMessage from '#lib/components/FormMessage.svelte';
	import Options from '#lib/components/Options.svelte';
	import PetPhoto from '#lib/components/PetPhoto.svelte';
	import SettingsHeader from '#lib/components/SettingsHeader.svelte';
	import { formatShortDate } from '#lib/domain/dates.js';
	import { statusLabels } from '#lib/labels.js';
	import { m } from '#lib/paraglide/messages.js';
	import { getLocale } from '#lib/paraglide/runtime.js';
	import { shrinkPhoto } from '#lib/shrink-photo.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const pet = $derived(data.pet);
	let editing = $state<string>(); // the id of a condition, or "new"
	/** The answer to an earlier form. It no longer matters once another one is opened. */
	let old = $state.raw<PageProps['form']>();
	function open(key?: string) {
		editing = key;
		old = form;
	}
	const failed = $derived(form && form !== old && 'message' in form ? form.message : undefined);
	// The answer goes under the form that was sent.
	const problem = $derived(editing ? undefined : failed);
	const conditionProblem = $derived(editing ? failed : undefined);
	const done = $derived(form && form !== old && 'done' in form ? form.done : undefined);
	let preview = $state<string>();
	const neutered = $derived(pet?.neutered === true ? 'yes' : pet?.neutered === false ? 'no' : '');
</script>

<SettingsHeader title={m.profile()} />
{#if !pet}<p class="mt-4 text-lg">{m.profile_first()}</p>{/if}

<div class="mt-6 grid gap-10 lg:grid-cols-2">
	<form
		method="POST"
		action="?/save"
		enctype="multipart/form-data"
		class="flex flex-col gap-4 self-start"
		{@attach enhance(() => async ({ update }) => {
			await update({ reset: false });
			preview = undefined;
		})}
	>
		<label class="flex cursor-pointer items-center gap-4 font-semibold text-accent">
			{#if preview}
				<img src={preview} alt="" class="size-20 rounded-full object-cover" />
			{:else}
				<PetPhoto photo={pet?.photo} class="size-20" />
			{/if}
			{m.photo_change()}
			<input
				type="file"
				name="photo"
				accept="image/jpeg,image/png,image/webp"
				class="sr-only"
				onchange={async (event) => (preview = await shrinkPhoto(event.currentTarget))}
			/>
		</label>
		<label class="label">
			{m.pet_name()}
			<input class="field" name="name" required maxlength="60" value={pet?.name ?? ''} />
		</label>
		<div class="grid grid-cols-2 items-end gap-3">
			<label class="label">
				{m.birth_date()}
				<input
					class="field"
					type="date"
					name="birthDate"
					max={data.today}
					value={pet?.birthDate ?? ''}
				/>
			</label>
			<label class="flex min-h-12 items-center gap-3">
				<input
					type="checkbox"
					class="size-5 accent-accent"
					name="birthDateEstimated"
					checked={pet?.birthDateEstimated ?? false}
				/>
				{m.birth_estimated()}
			</label>
		</div>
		<label class="label">
			{m.breed()}
			<input class="field" name="breed" maxlength="80" value={pet?.breed ?? ''} />
		</label>
		<div class="grid grid-cols-2 gap-3">
			<label class="label">
				{m.sex()}
				<select class="field" name="sex" value={pet?.sex ?? ''}>
					<Options labels={{ female: m.sex_female, male: m.sex_male }} none={m.not_set()} />
				</select>
			</label>
			<label class="label">
				{m.neutered()}
				<select class="field" name="neutered" value={neutered}>
					<Options labels={{ yes: m.yes, no: m.no }} none={m.not_set()} />
				</select>
			</label>
		</div>
		<label class="label">
			{m.notes()}
			<textarea class="field" name="notes" rows="4" maxlength="5000" value={pet?.notes ?? ''}
			></textarea>
		</label>
		<FormMessage message={problem ?? done} good={!problem} />
		<button class="button self-start">{m.save()}</button>
	</form>

	{#if pet}
		<section>
			<h2 class="heading">{m.conditions()}</h2>
			{#if data.conditions.length === 0}<p class="mt-2 text-muted">{m.conditions_empty()}</p>{/if}
			<ul>
				{#each data.conditions as item (item.id)}
					<li class="border-b border-line py-3">
						{#if editing === item.id}
							{@render conditionForm(item)}
						{:else}
							<div class="flex items-start gap-3">
								<div class="flex-1">
									<p class="font-semibold">{item.name}</p>
									<p class="text-sm text-muted">
										{statusLabels[item.status]()}{#if item.diagnosedOn}, {formatShortDate(
												item.diagnosedOn,
												getLocale()
											)}{/if}
									</p>
									{#if item.notes}<p class="mt-1 whitespace-pre-line">{item.notes}</p>{/if}
								</div>
								<button class="button-quiet" onclick={() => open(item.id)}>{m.edit()}</button>
							</div>
						{/if}
					</li>
				{/each}
			</ul>
			{#if editing === 'new'}
				<div class="mt-4">{@render conditionForm()}</div>
			{:else}
				<button class="button-quiet mt-3 -ml-3" onclick={() => open('new')}>
					{m.condition_add()}
				</button>
			{/if}
		</section>
	{/if}
</div>

{#snippet conditionForm(item?: PageProps['data']['conditions'][number])}
	<form
		method="POST"
		action="?/condition"
		class="flex flex-col gap-3"
		{@attach enhance(() => async ({ result, update }) => {
			await update({ reset: false });
			if (result.type === 'success') editing = undefined;
		})}
	>
		<input type="hidden" name="id" value={item?.id ?? ''} />
		<label class="label">
			{m.condition_name()}
			<input class="field" name="name" required maxlength="120" value={item?.name ?? ''} />
		</label>
		<div class="grid grid-cols-2 gap-3">
			<label class="label">
				{m.diagnosed_on()}
				<input
					class="field"
					type="date"
					name="diagnosedOn"
					max={data.today}
					value={item?.diagnosedOn ?? ''}
				/>
			</label>
			<label class="label">
				{m.status()}
				<select class="field" name="status" value={item?.status ?? 'active'}>
					<Options labels={statusLabels} />
				</select>
			</label>
		</div>
		<label class="label">
			{m.notes()}
			<textarea class="field" name="notes" rows="3" maxlength="5000" value={item?.notes ?? ''}
			></textarea>
		</label>
		<FormMessage message={conditionProblem} />
		<div class="flex gap-2">
			<button class="button">{m.save()}</button>
			<button type="button" class="button-quiet" onclick={() => open()}>
				{m.cancel()}
			</button>
			{#if item}
				<button class="button-quiet ml-auto" formaction="?/removeCondition" formnovalidate>
					{m.remove()}
				</button>
			{/if}
		</div>
	</form>
{/snippet}
