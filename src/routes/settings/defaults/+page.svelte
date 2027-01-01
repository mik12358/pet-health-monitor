<script lang="ts">
	import { enhance, type SubmitFunction } from '$app/forms';
	import FormMessage from '#lib/components/FormMessage.svelte';
	import MealFields from '#lib/components/MealFields.svelte';
	import StartsOnSwitch from '#lib/components/StartsOnSwitch.svelte';
	import TodayChoice from '#lib/components/TodayChoice.svelte';
	import SettingsHeader from '#lib/components/SettingsHeader.svelte';
	import { episodeLabels, labelOf, momentLabels } from '#lib/labels.js';
	import { resolve } from '$app/paths';
	import { m } from '#lib/paraglide/messages.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	type Meal = PageProps['data']['meals'][number];
	type Note = PageProps['data']['notes'][number];
	let editing = $state<string>(); // the id of an item, or "meal", "note" or "episode" for a new one
	/** The answer to an earlier form. It no longer matters once another one is opened. */
	let old = $state.raw<PageProps['form']>();
	const message = $derived(form === old ? undefined : form?.message);
	function open(key?: string) {
		editing = key;
		old = form;
	}
	const unused = $derived(
		Object.entries(episodeLabels).filter(
			([type]) => type !== 'other' && !data.episodes.some((one) => one.type === type)
		)
	);

	const mealDetail = (item: Meal) =>
		[`${item.grams} g`, labelOf(momentLabels, item.moment)].filter(Boolean).join(', ');

	const closeWhenSaved: SubmitFunction =
		() =>
		async ({ result, update }) => {
			await update({ reset: false });
			if (result.type === 'success') editing = undefined;
		};
</script>

<SettingsHeader title={m.defaults()} />
<p class="mt-3 max-w-xl text-muted">
	{m.defaults_text()}
	<a class="font-semibold text-accent underline" href={resolve('/treatments')}>
		{m.medicines_where()}
	</a>
</p>

<div class="mt-6 grid gap-10 lg:grid-cols-2">
	<section>
		<h2 class="heading">{m.food()}</h2>
		{#if data.meals.length === 0}<p class="mt-2 text-muted">{m.defaults_none()}</p>{/if}
		<ul>
			{#each data.meals as item (item.id)}
				<li class="border-b border-line">
					{#if editing === item.id}
						{@render mealForm(item)}
					{:else}
						{@render row('meal', item, item.food, mealDetail(item))}
					{/if}
				</li>
			{/each}
		</ul>
		{#if editing === 'meal'}
			{@render mealForm()}
		{:else}
			<button class="button-quiet mt-2 -ml-3" onclick={() => open('meal')}>
				{m.add()}: {m.food().toLowerCase()}
			</button>
		{/if}
	</section>

	<section>
		<h2 class="heading">{m.notes()}</h2>
		{#if data.notes.length === 0}<p class="mt-2 text-muted">{m.defaults_none()}</p>{/if}
		<ul>
			{#each data.notes as item (item.id)}
				<li class="border-b border-line">
					{#if editing === item.id}
						{@render noteForm(item)}
					{:else}
						{@render row('note', item, item.text)}
					{/if}
				</li>
			{/each}
		</ul>
		{#if editing === 'note'}
			{@render noteForm()}
		{:else}
			<button class="button-quiet mt-2 -ml-3" onclick={() => open('note')}>
				{m.add()}: {m.notes().toLowerCase()}
			</button>
		{/if}
	</section>

	<section>
		<h2 class="heading">{m.episodes()}</h2>
		<p class="mt-2 text-muted">{m.default_episodes_text()}</p>
		<ul>
			{#each data.episodes as item (item.id)}
				{const name = $derived(labelOf(episodeLabels, item.type))}
				<li class="flex min-h-14 items-center gap-2 border-b border-line">
					<span class="flex-1 font-semibold">{name}</span>
					<form method="POST" action="?/removeEpisode" {@attach enhance()}>
						<input type="hidden" name="id" value={item.id} />
						<button class="button-quiet" aria-label="{m.remove()}: {name}">{m.remove()}</button>
					</form>
				</li>
			{/each}
		</ul>
		{#if editing === 'episode'}
			{@render episodeForm()}
		{:else}
			<button class="button-quiet mt-2 -ml-3" onclick={() => open('episode')}>
				{m.add()}: {m.episodes().toLowerCase()}
			</button>
		{/if}
	</section>
</div>

{#snippet row(
	kind: 'meal' | 'note',
	item: { id: string; startsOn: boolean },
	name: string,
	detail = ''
)}
	<div class="flex min-h-16 items-center gap-2">
		<button
			class="flex-1 cursor-pointer py-2 text-left"
			aria-label="{m.edit()}: {name} {detail}"
			onclick={() => open(item.id)}
		>
			<span class="block font-semibold">{name}</span>
			{#if detail}<span class="block text-sm text-muted">{detail}</span>{/if}
		</button>
		<StartsOnSwitch {item} type={kind} name="{name} {detail}" />
	</div>
{/snippet}

{#snippet buttons(kind: 'meal' | 'note', id?: string)}
	<input type="hidden" name="id" value={id ?? ''} />
	<FormMessage {message} />
	<div class="flex gap-2">
		<button class="button">{m.save()}</button>
		<button type="button" class="button-quiet" onclick={() => open()}>
			{m.cancel()}
		</button>
		{#if id}
			<button
				class="button-quiet ml-auto"
				formaction="?/remove"
				formnovalidate
				name="type"
				value={kind}
			>
				{m.remove()}
			</button>
		{/if}
	</div>
{/snippet}

{#snippet mealForm(item?: Meal)}
	<form
		method="POST"
		action="?/meal"
		class="flex flex-col gap-3 py-4"
		{@attach enhance(closeWhenSaved)}
	>
		<MealFields foods={data.foods} values={item} />
		<TodayChoice
			name="startsOn"
			value={String(item?.startsOn ?? true)}
			choices={[
				{ value: 'true', label: m.food_selected(), text: m.food_selected_text() },
				{ value: 'false', label: m.food_to_confirm(), text: m.food_to_confirm_text() }
			]}
		/>
		{@render buttons('meal', item?.id)}
	</form>
{/snippet}

{#snippet noteForm(item?: Note)}
	<form
		method="POST"
		action="?/note"
		class="flex flex-col gap-3 py-4"
		{@attach enhance(closeWhenSaved)}
	>
		<label class="label">
			{m.default_note()}
			<input class="field" name="text" required maxlength="200" value={item?.text ?? ''} />
		</label>
		<TodayChoice
			name="startsOn"
			value={String(item?.startsOn ?? true)}
			choices={[
				{ value: 'true', label: m.note_selected(), text: m.note_selected_text() },
				{ value: 'false', label: m.note_to_confirm(), text: m.note_to_confirm_text() }
			]}
		/>
		{@render buttons('note', item?.id)}
	</form>
{/snippet}

{#snippet episodeForm()}
	<form
		method="POST"
		action="?/episode"
		class="flex flex-col gap-3 py-4"
		{@attach enhance(closeWhenSaved)}
	>
		<label class="label">
			{m.episode_name()}
			<input class="field" name="type" list="episode-types" required maxlength="60" />
			<datalist id="episode-types">
				{#each unused as [type, label] (type)}<option value={label()}></option>{/each}
			</datalist>
		</label>
		{@render buttons('note')}
	</form>
{/snippet}
