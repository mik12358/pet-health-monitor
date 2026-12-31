<script lang="ts">
	import { enhance, type SubmitFunction } from '$app/forms';
	import FormMessage from '#lib/components/FormMessage.svelte';
	import MealFields from '#lib/components/MealFields.svelte';
	import SettingsHeader from '#lib/components/SettingsHeader.svelte';
	import { labelOf, momentLabels } from '#lib/labels.js';
	import { m } from '#lib/paraglide/messages.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	type Meal = PageProps['data']['meals'][number];
	type Note = PageProps['data']['notes'][number];
	let editing = $state<string>(); // the id of an item, "meal" or "note" for a new one

	const mealDetail = (item: Meal) =>
		[`${item.grams} g`, labelOf(momentLabels, item.moment)].filter(Boolean).join(', ');

	const closeWhenSaved: SubmitFunction =
		() =>
		async ({ result, update }) => {
			await update();
			if (result.type === 'success') editing = undefined;
		};
</script>

<SettingsHeader title={m.defaults()} />
<p class="mt-3 max-w-xl text-muted">{m.defaults_text()}</p>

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
			<button class="button-quiet mt-2 -ml-3" onclick={() => (editing = 'meal')}>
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
			<button class="button-quiet mt-2 -ml-3" onclick={() => (editing = 'note')}>
				{m.add()}: {m.notes().toLowerCase()}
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
			onclick={() => (editing = item.id)}
		>
			<span class="block font-semibold">{name}</span>
			{#if detail}<span class="block text-sm text-muted">{detail}</span>{/if}
		</button>
		<form method="POST" action="?/startsOn" {@attach enhance()}>
			<input type="hidden" name="id" value={item.id} />
			<input type="hidden" name="type" value={kind} />
			<input type="hidden" name="startsOn" value={String(!item.startsOn)} />
			<button
				role="switch"
				aria-checked={item.startsOn}
				aria-label="{m.starts_on()}: {name} {detail}"
				class="flex min-h-11 cursor-pointer items-center gap-2 text-sm font-semibold text-muted"
			>
				{item.startsOn ? m.state_on() : m.state_off()}
				<span
					class={[
						'flex h-8 w-13 rounded-full p-1 transition-colors motion-reduce:transition-none',
						item.startsOn ? 'justify-end bg-accent' : 'bg-muted'
					]}
				>
					<span class="size-6 rounded-full bg-bg"></span>
				</span>
			</button>
		</form>
	</div>
{/snippet}

{#snippet buttons(kind: 'meal' | 'note', id?: string)}
	<input type="hidden" name="id" value={id ?? ''} />
	<FormMessage message={form?.message} />
	<div class="flex gap-2">
		<button class="button">{m.save()}</button>
		<button type="button" class="button-quiet" onclick={() => (editing = undefined)}>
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
		{@render buttons('note', item?.id)}
	</form>
{/snippet}
