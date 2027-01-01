<script lang="ts">
	import { beforeNavigate } from '$app/navigation';
	import { onMount, tick, untrack } from 'svelte';
	import { resolve } from '$app/paths';
	import Counter from '#lib/components/Counter.svelte';
	import FormMessage from '#lib/components/FormMessage.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import MealFields from '#lib/components/MealFields.svelte';
	import Options from '#lib/components/Options.svelte';
	import PetPhoto from '#lib/components/PetPhoto.svelte';
	import { addDays, formatDate, formatShortDate } from '#lib/domain/dates.js';
	import { formatWeight } from '#lib/domain/weight.js';
	import {
		ageLabel,
		episodeLabels,
		labelOf,
		momentLabels,
		planLabel,
		progressLabel,
		severityLabels
	} from '#lib/labels.js';
	import { m } from '#lib/paraglide/messages.js';
	import { getLocale } from '#lib/paraglide/runtime.js';
	import type { RecordAction } from '#lib/domain/records.js';
	import { outbox } from '#lib/offline/outbox.svelte.js';
	import type { Day } from '#lib/server/services/days.js';

	type Problem = { field: string; message: string };
	type Props = {
		day: Day;
		today: string;
		pet: { name: string; photo: string | null; birthDate: string | null };
		foods: { name: string; kind: string }[];
		/** Shows the copy on the device, and moves between its days. */
		offline?: boolean;
		problem?: Problem;
	};
	let { day: saved, today, pet, foods, offline = false, problem: initialProblem }: Props = $props();

	// The page brings a day, then each saved record brings it again, up to date.
	let latest = $derived(saved);
	const day = $derived(outbox.apply(latest));
	onMount(() => {
		const update = (fresh: Day) => {
			if (fresh.date === latest.date) latest = fresh;
		};
		outbox.onSaved = update;
		return () => {
			clearTimeout(typing);
			if (outbox.onSaved === update) outbox.onSaved = undefined;
		};
	});
	const locale = getLocale();
	const isToday = $derived(day.date === today);
	const isYesterday = $derived(day.date === addDays(today, -1));
	const longDate = $derived(formatDate(day.date, locale));
	const pending = $derived(
		[...day.meals, ...day.doses, ...day.notes].filter((item) => item.state === 'suggested').length
	);

	const first = untrack(() => initialProblem);
	/** What is wrong in the open form. */
	let problem = $state(first?.field === 'weight' ? undefined : first);
	/** A weight that makes no sense stays in its field, to be corrected. */
	let wrongWeight = $state<{ text?: string; message: string } | undefined>(
		first?.field === 'weight' ? first : undefined
	);
	let editing = $state<string>(); // the key of a meal, "meal" or "episode" for a new one
	// The note as it is being written. What is saved has no spaces around it, and showing that at once
	// would take away the space or the new line before the next word.
	let writing = $state<string>();

	/** Records a form here instead of loading a page. The action is in its address, as "?/name". */
	function submit(event: SubmitEvent) {
		event.preventDefault();
		const form = event.target as HTMLFormElement;
		settle(form);
		const submitter = event.submitter as HTMLButtonElement | null;
		const address = submitter?.getAttribute('formaction') ?? form.getAttribute('action') ?? '';
		const { date, ...fields } = Object.fromEntries(new FormData(form)) as Record<string, string>;
		const action = address.slice(2) as RecordAction;
		const wrong = outbox.add({ date, action, fields });
		if (action === 'weight') wrongWeight = wrong && { text: fields.weight, message: wrong.message };
		else problem = wrong;
		if (!wrong && form.hasAttribute('data-closes')) close();
	}

	/** Leaves a field that saves itself. A phone keeps it active when a button is tapped or the app closes. */
	function settle(submitted?: HTMLFormElement) {
		const field = document.activeElement;
		if (!(field instanceof HTMLElement) || !field.matches('[data-autosave]')) return;
		// A note saves itself while it is being written, and must not lose the keyboard.
		if (!submitted?.contains(field)) field.blur();
	}
	beforeNavigate(() => settle());

	function addEpisode(type: string) {
		settle();
		const fields = { type, time: now(), severity: '', notes: '' };
		problem = outbox.add({ date: day.date, action: 'episode', fields });
	}

	/** Opens a form, or closes it if it is open. What was wrong in another one no longer matters. */
	function toggleForm(key: string) {
		editing = editing === key ? undefined : key;
		problem = undefined;
	}

	/** Closes the open form and puts the focus back on the button that opened it. */
	function close() {
		const opener = `edit-${editing}`;
		editing = undefined;
		problem = undefined;
		void tick().then(() => document.getElementById(opener)?.focus());
	}
	/** A new form takes the place of its button, so it takes the focus too. */
	const focusFirst = (form: HTMLFormElement) =>
		form.querySelector<HTMLElement>('input:not([type=hidden]), select')?.focus();

	let typing: ReturnType<typeof setTimeout>;
	function saveNote(field: HTMLTextAreaElement, delay: number) {
		clearTimeout(typing);
		const owner = field.form;
		typing = setTimeout(() => owner?.isConnected && owner.requestSubmit(), delay);
	}

	const mealDetail = (item: Day['meals'][number]) =>
		[
			labelOf(momentLabels, item.moment),
			item.eaten === null
				? item.offered === null
					? ''
					: `${item.offered} g`
				: m.grams_eaten_of({ eaten: item.eaten, offered: item.offered ?? '–' })
		]
			.filter(Boolean)
			.join(', ');

	/** Types in the words of a person, from the defaults, an import or this day. */
	const otherTypes = $derived(
		[...new Set([...(day.quickEpisodes ?? []), ...day.episodes].map(({ type }) => type))].filter(
			(type) => !Object.hasOwn(episodeLabels, type)
		)
	);

	const isOn = (state: string) => state === 'recorded' || state === 'suggested';

	const now = () =>
		isToday ? new Date().toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' }) : '';
</script>

<svelte:document onvisibilitychange={() => document.visibilityState === 'hidden' && settle()} />

<header class="flex items-center gap-3">
	<PetPhoto photo={pet.photo} class="size-16" />
	<div class="min-w-0 flex-1">
		<h1 class="title first-letter:uppercase">
			{isToday ? m.nav_today() : isYesterday ? m.yesterday() : longDate}
		</h1>
		<p class="text-muted">
			{#if isToday || isYesterday}<span class="inline-block first-letter:uppercase">
					{longDate}
				</span><br />{/if}{pet.name}{#if pet.birthDate}, {ageLabel(pet.birthDate, today)}{/if}
		</p>
	</div>
	<a
		class="round border border-line"
		href="{resolve(offline ? '/offline' : '/')}?date={addDays(day.date, -1)}"
		aria-label={m.day_previous()}
	>
		<Icon name="left" />
	</a>
	{#if !isToday}
		<a
			class="round border border-line"
			href="{resolve(offline ? '/offline' : '/')}?date={addDays(day.date, 1)}"
			aria-label={m.day_next()}
		>
			<Icon name="right" />
		</a>
	{/if}
</header>

<div class="mt-8 grid gap-10 lg:grid-cols-2 lg:gap-16">
	<div class="flex flex-col gap-8">
		<section>
			<h2 class="heading">{m.meals()}</h2>
			{#if day.meals.length === 0}
				<p class="mt-2 text-muted">{m.meals_empty()}</p>
				<a class="button-quiet -ml-3" href={resolve('/settings/defaults')}>{m.defaults()}</a>
			{/if}
			<ul class="mt-2">
				{#each day.meals as item (item.key)}
					<li class="border-b border-line">
						<div class="flex min-h-16 items-center gap-3">
							{#if item.defaultMealId}
								{@render toggle(
									item.defaultMealId,
									[item.food, labelOf(momentLabels, item.moment)].filter(Boolean).join(', '),
									item.state
								)}
							{:else}
								<span class="round bg-accent text-on-accent"><Icon name="check" /></span>
							{/if}
							<button
								class="min-h-14 flex-1 cursor-pointer text-left"
								aria-label={m.amounts_edit({ food: `${item.food}, ${mealDetail(item)}` })}
								id="edit-{item.key}"
								aria-expanded={editing === item.key}
								onclick={() => toggleForm(item.key)}
							>
								<span class={['block font-semibold', item.state === 'off' && 'text-muted']}>
									{item.food}
								</span>
								<span class="block text-sm text-muted">{mealDetail(item)}</span>
							</button>
						</div>
						{#if editing === item.key}{@render amountsForm(item)}{/if}
					</li>
				{/each}
			</ul>
			{#if editing === 'meal'}
				<form
					onsubmit={submit}
					method="POST"
					action="?/extraMeal"
					{@attach focusFirst}
					class="flex flex-col gap-3 py-4"
					data-closes
				>
					{@render dateField()}
					<MealFields {foods} values={{ moment: now() }} />
					<FormMessage message={problem?.message} />
					{@render formButtons()}
				</form>
			{:else}
				<button class="button-quiet mt-2 -ml-3" id="edit-meal" onclick={() => toggleForm('meal')}>
					<Icon name="plus" />{m.meal_add()}
				</button>
			{/if}
		</section>

		<section>
			<h2 class="heading">{m.medicines()}</h2>
			{#if day.doses.length === 0}
				<p class="mt-2 text-muted">{m.medicines_empty()}</p>
				<a class="button-quiet -ml-3" href={resolve('/treatments')}>{m.nav_treatments()}</a>
			{/if}
			<ul class="mt-2">
				{#each day.doses as item (item.treatmentId + item.slot)}
					<li class="flex min-h-18 items-center gap-3 border-b border-line py-2">
						{@render toggle(
							item.treatmentId,
							[item.name, item.slot].filter(Boolean).join(', '),
							item.state,
							item.slot
						)}
						<div class="flex-1">
							<p
								class={[
									'font-semibold',
									(item.state === 'off' || item.state === 'skipped') && 'text-muted'
								]}
							>
								{item.name}
							</p>
							<p class="text-sm text-muted">
								{planLabel(
									[item.slot],
									item.dose,
									item.unit,
									locale
								)}{#if item.state === 'skipped'}<strong>, {m.dose_skipped()}</strong>{/if}
							</p>
							<p class="text-sm text-muted">{progressLabel(item.progress)}</p>
						</div>
					</li>
				{/each}
			</ul>
		</section>
	</div>

	<div class="flex flex-col gap-8">
		<div>
			<Counter counter="pee" label={m.pee()} date={day.date} value={day.pee} />
			<Counter counter="poop" label={m.poop()} date={day.date} value={day.poop} />
			<form onsubmit={submit} method="POST" action="?/weight">
				{@render dateField()}
				<label class="flex min-h-20 items-center gap-3 border-b border-line py-3">
					<span class="flex-1">
						<span class="heading block">{m.weight()}</span>
						<span class="block text-sm text-muted">
							{day.lastWeight
								? m.weight_last({
										weight: formatWeight(day.lastWeight.grams ?? 0, locale),
										date: formatShortDate(day.lastWeight.date, locale)
									})
								: m.weight_first()}
						</span>
					</span>
					<input
						class="field w-28 text-right text-lg font-bold"
						data-autosave
						name="weight"
						inputmode="decimal"
						autocomplete="off"
						maxlength="7"
						aria-invalid={!!wrongWeight}
						value={wrongWeight?.text ?? (day.weight ? formatWeight(day.weight, locale) : '')}
						onchange={(event) => event.currentTarget.form?.requestSubmit()}
					/>
					<span class="font-semibold">kg</span>
				</label>
				<FormMessage message={wrongWeight?.message} />
			</form>
		</div>

		<section class="flex flex-col gap-3">
			<h2 class="heading">{m.notes_and_episodes()}</h2>
			{#if day.notes.length}
				<ul class="flex flex-wrap gap-2">
					{#each day.notes as item (item.id)}
						<li>
							<form onsubmit={submit} method="POST" action="?/note">
								{@render toggleFields(item.id, item.state)}
								<button
									aria-pressed={item.state !== 'off'}
									class={[
										'chip gap-2',
										item.state === 'recorded' && 'border-accent bg-accent text-on-accent',
										item.state === 'suggested' && 'border-dashed border-accent bg-soft text-accent'
									]}
								>
									{#if item.state !== 'off'}<Icon name="check" class="size-4" />{/if}{item.text}
								</button>
							</form>
						</li>
					{/each}
				</ul>
			{/if}
			<form onsubmit={submit} method="POST" action="?/freeNote">
				{@render dateField()}
				<textarea
					class="field"
					data-autosave
					name="text"
					rows="3"
					maxlength="5000"
					aria-label={m.free_note()}
					placeholder={m.free_note()}
					value={writing ?? day.freeNote}
					oninput={(event) => {
						writing = event.currentTarget.value;
						saveNote(event.currentTarget, 1000);
					}}
					onblur={() => (writing = undefined)}
					onchange={(event) => {
						clearTimeout(typing);
						event.currentTarget.form?.requestSubmit();
					}}></textarea>
			</form>
			{#if day.quickEpisodes?.length}
				<div class="flex flex-wrap gap-2" role="group" aria-label={m.episode_quick()}>
					{#each day.quickEpisodes as item (item.id)}
						{const name = $derived(labelOf(episodeLabels, item.type))}
						{const times = $derived(day.episodes.filter((one) => one.type === item.type).length)}
						<button
							class={['chip gap-2', times && 'border-accent bg-accent text-on-accent']}
							aria-label={m.episode_quick_add({ name: times > 1 ? `${name} × ${times}` : name })}
							onclick={() => addEpisode(item.type)}
						>
							<Icon name="plus" class="size-4" />{times > 1 ? `${name} × ${times}` : name}
						</button>
					{/each}
				</div>
			{/if}
			{#if day.episodes.length}
				<ul>
					{#each day.episodes as item (item.id)}
						{const name = $derived(labelOf(episodeLabels, item.type))}
						{const detail = $derived(
							[item.time, labelOf(severityLabels, item.severity), item.notes]
								.filter(Boolean)
								.join(', ')
						)}
						<li class="border-b border-line">
							<button
								class="min-h-14 w-full cursor-pointer py-2 text-left"
								id="edit-{item.id}"
								aria-label="{m.edit()}: {name} {detail || m.episode_details()}"
								aria-expanded={editing === item.id}
								onclick={() => toggleForm(item.id)}
							>
								<span class="block font-semibold">{name}</span>
								<span class="block text-sm text-muted">
									{detail || m.episode_details()}
								</span>
							</button>
							{#if editing === item.id}{@render episodeForm(item)}{/if}
						</li>
					{/each}
				</ul>
			{/if}
			{#if editing === 'episode'}
				{@render episodeForm()}
			{:else}
				<button
					class="button-quiet -ml-3 self-start"
					id="edit-episode"
					onclick={() => toggleForm('episode')}
				>
					<Icon name="plus" />{m.episode_add()}
				</button>
			{/if}
		</section>

		<p class="rounded-2xl bg-soft px-4 py-3 text-sm">
			<strong class="block">{m.autosave()}</strong>
			{#if pending}{isToday ? m.autosave_today() : m.autosave_past()}{/if}
		</p>
	</div>
</div>

{#snippet dateField()}
	<input type="hidden" name="date" value={day.date} />
{/snippet}

{#snippet toggleFields(id: string, state: string)}
	{@render dateField()}
	<input type="hidden" name="id" value={id} />
	<input type="hidden" name="on" value={String(!isOn(state))} />
{/snippet}

{#snippet formButtons()}
	<div class="flex gap-2">
		<button class="button">{m.save()}</button>
		<button type="button" class="button-quiet" onclick={close}>
			{m.cancel()}
		</button>
	</div>
{/snippet}

{#snippet toggle(id: string, name: string, state: Day['doses'][number]['state'], slot?: string)}
	<form onsubmit={submit} method="POST" action={slot !== undefined ? '?/dose' : '?/meal'}>
		{@render toggleFields(id, state)}
		{#if slot !== undefined}<input type="hidden" name="slot" value={slot} />{/if}
		<button
			aria-label={name}
			aria-pressed={isOn(state)}
			class={[
				'round border-2',
				state === 'recorded' && 'border-accent bg-accent text-on-accent',
				state === 'suggested' && 'border-dashed border-accent bg-soft text-accent',
				!isOn(state) && 'border-line'
			]}
		>
			{#if isOn(state)}<Icon name="check" />{/if}
		</button>
	</form>
{/snippet}

{#snippet amountsForm(item: Day['meals'][number])}
	<form
		onsubmit={submit}
		method="POST"
		action="?/amounts"
		class="flex flex-col gap-3 pb-4"
		data-closes
	>
		{@render dateField()}
		<input type="hidden" name="mealId" value={item.mealId ?? ''} />
		<input type="hidden" name="defaultMealId" value={item.defaultMealId ?? ''} />
		<div class="grid grid-cols-2 gap-3">
			<label class="label">
				{m.grams_offered()}
				<input
					class="field"
					name="offered"
					inputmode="decimal"
					required
					maxlength="6"
					value={item.offered ?? ''}
				/>
			</label>
			<label class="label">
				{m.grams_eaten()}
				<input
					class="field"
					name="eaten"
					inputmode="decimal"
					maxlength="6"
					placeholder={m.optional()}
					value={item.eaten ?? ''}
				/>
			</label>
		</div>
		<FormMessage message={problem?.message} />
		<div class="flex gap-2">
			<button class="button">{m.save()}</button>
			<button type="button" class="button-quiet" onclick={close}>
				{m.cancel()}
			</button>
			{#if !item.defaultMealId}
				<button class="button-quiet ml-auto" formaction="?/removeMeal" formnovalidate>
					{m.remove()}
				</button>
			{/if}
		</div>
	</form>
{/snippet}

{#snippet episodeForm(item?: Day['episodes'][number])}
	<form
		onsubmit={submit}
		method="POST"
		action={item ? '?/editEpisode' : '?/episode'}
		{@attach focusFirst}
		class="flex flex-col gap-3 rounded-2xl bg-soft p-4"
		data-closes
	>
		{@render dateField()}
		{#if item}<input type="hidden" name="id" value={item.id} />{/if}
		<select class="field" name="type" aria-label={m.episode_what()} value={item?.type ?? 'vomit'}>
			<Options labels={episodeLabels} />
			{#each otherTypes as type (type)}<option value={type}>{type}</option>{/each}
		</select>
		<div class="grid grid-cols-2 gap-3">
			<label class="label">
				{m.time()}
				<input class="field" type="time" name="time" value={item ? (item.time ?? '') : now()} />
			</label>
			<label class="label">
				{m.severity()}
				<select class="field" name="severity" value={item?.severity ?? ''}>
					<Options labels={severityLabels} none={m.not_set()} />
				</select>
			</label>
		</div>
		<label class="label">
			{m.notes()}
			<input
				class="field"
				name="notes"
				maxlength="1000"
				placeholder={m.optional()}
				value={item?.notes ?? ''}
			/>
		</label>
		<FormMessage message={problem?.message} />
		<div class="flex gap-2">
			<button class="button">{m.save()}</button>
			<button type="button" class="button-quiet" onclick={close}>{m.cancel()}</button>
			{#if item}
				<button class="button-quiet ml-auto" formaction="?/removeEpisode" formnovalidate>
					{m.remove()}
				</button>
			{/if}
		</div>
	</form>
{/snippet}
