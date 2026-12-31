<script lang="ts">
	import { kindLabels, momentLabels } from '#lib/labels.js';
	import { m } from '#lib/paraglide/messages.js';
	import Options from './Options.svelte';

	type Values = { food?: string; kind?: string; grams?: number; moment?: string | null };
	let { foods, values = {} }: { foods: { name: string; kind: string }[]; values?: Values } =
		$props();
	const listId = $props.id();
	let kind: HTMLSelectElement;

	/** A food that is already known brings its own kind. */
	function fillKind(name: string) {
		const known = foods.find((food) => food.name.toLowerCase() === name.trim().toLowerCase());
		if (known) kind.value = known.kind;
	}
</script>

<label class="label">
	{m.food_name()}
	<input
		class="field"
		name="food"
		list={listId}
		required
		maxlength="80"
		value={values.food ?? ''}
		oninput={(event) => fillKind(event.currentTarget.value)}
	/>
	<datalist id={listId}>
		{#each foods as food (food.name)}<option value={food.name}></option>{/each}
	</datalist>
</label>
<div class="grid grid-cols-3 gap-3">
	<label class="label">
		{m.grams()}
		<input
			class="field"
			name="grams"
			inputmode="decimal"
			required
			maxlength="6"
			value={values.grams ?? ''}
		/>
	</label>
	<label class="label">
		{m.moment()}
		<select class="field" name="moment" value={values.moment ?? ''}>
			<Options labels={momentLabels} none="–" />
		</select>
	</label>
	<label class="label">
		{m.food_kind()}
		<select bind:this={kind} class="field" name="kind" value={values.kind ?? 'wet'}>
			<Options labels={kindLabels} />
		</select>
	</label>
</div>
