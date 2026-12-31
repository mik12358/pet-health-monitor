<script lang="ts">
	import { resolve } from '$app/paths';
	import Icon from '#lib/components/Icon.svelte';
	import { version } from '../../../package.json';
	import { forgetSnapshot } from '#lib/offline/snapshot.js';
	import { m } from '#lib/paraglide/messages.js';
	import { getLocale, locales, setLocale } from '#lib/paraglide/runtime.js';

	const links = [
		{ href: resolve('/settings/guide'), label: m.guide },
		{ href: resolve('/settings/profile'), label: m.profile },
		{ href: resolve('/settings/defaults'), label: m.defaults },
		{ href: resolve('/settings/import'), label: m.data_import },
		{ href: resolve('/settings/export'), label: m.data_export },
		{ href: resolve('/settings/account'), label: m.account },
		{ href: resolve('/settings/install'), label: m.install },
		{ href: resolve('/settings/backup'), label: m.backup }
	];
	const names = { it: m.language_it, en: m.language_en };
</script>

<svelte:head><title>{m.nav_settings()} · {m.app_name()}</title></svelte:head>

<h1 class="title">{m.nav_settings()}</h1>

<ul class="mt-4 max-w-md">
	{#each links as link (link.href)}
		<li class="border-b border-line">
			<a href={link.href} class="flex min-h-14 items-center justify-between text-lg font-semibold">
				{link.label()}<Icon name="right" />
			</a>
		</li>
	{/each}
</ul>

<fieldset class="mt-8 max-w-md">
	<legend class="text-lg font-bold">{m.language()}</legend>
	<div class="mt-3 flex gap-1 rounded-2xl bg-soft p-1">
		{#each locales as locale (locale)}
			<label
				class="flex min-h-11 flex-1 cursor-pointer items-center justify-center rounded-xl font-semibold text-muted has-checked:bg-bg has-checked:text-accent has-focus-visible:outline-3 has-focus-visible:outline-accent"
			>
				<input
					type="radio"
					name="locale"
					class="sr-only"
					value={locale}
					checked={locale === getLocale()}
					onchange={() => setLocale(locale)}
				/>
				{names[locale]()}
			</label>
		{/each}
	</div>
</fieldset>
<form method="POST" action="?/signOut" class="mt-8" onsubmit={forgetSnapshot}>
	<button class="chip">{m.sign_out()}</button>
</form>
<p class="mt-8 text-sm text-muted">{m.version({ version })}</p>
