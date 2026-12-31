<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import Icon from './Icon.svelte';
	import cat from '#lib/assets/favicon.svg';
	import { m } from '#lib/paraglide/messages.js';

	const items = [
		{ href: resolve('/'), label: m.nav_today, icon: 'today' },
		{
			href: resolve('/[section=section]', { section: 'history' }),
			label: m.nav_history,
			icon: 'history'
		},
		{
			href: resolve('/[section=section]', { section: 'charts' }),
			label: m.nav_charts,
			icon: 'charts'
		},
		{
			href: resolve('/[section=section]', { section: 'treatments' }),
			label: m.nav_treatments,
			icon: 'treatments'
		},
		{ href: resolve('/settings'), label: m.nav_settings, icon: 'settings' }
	] as const;

	const isCurrent = (href: string) =>
		href === resolve('/') ? page.url.pathname === href : page.url.pathname.startsWith(href);
</script>

<nav
	aria-label={m.nav_label()}
	class="sticky bottom-0 flex border-t border-line bg-bg px-2 pt-1 pb-[max(0.5rem,env(safe-area-inset-bottom))] lg:top-0 lg:bottom-auto lg:h-dvh lg:w-60 lg:flex-none lg:flex-col lg:gap-1 lg:border-t-0 lg:border-r lg:p-4"
>
	<div class="mb-6 hidden items-center gap-3 px-3 pt-4 font-bold lg:flex">
		<img src={cat} alt="" class="size-9" />
		{m.app_name()}
	</div>
	{#each items as item (item.icon)}
		<a
			href={item.href}
			aria-current={isCurrent(item.href) ? 'page' : undefined}
			class={[
				'flex min-h-14 flex-1 flex-col items-center justify-center gap-1 text-xs lg:min-h-12 lg:flex-none lg:flex-row lg:justify-start lg:gap-3 lg:rounded-xl lg:px-3 lg:text-base',
				isCurrent(item.href)
					? 'font-bold text-accent lg:bg-soft'
					: 'font-medium text-muted lg:hover:text-ink'
			]}
		>
			<Icon name={item.icon} class="size-5.5" />
			{item.label()}
		</a>
	{/each}
</nav>
