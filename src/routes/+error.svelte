<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { m } from '#lib/paraglide/messages.js';
</script>

<h1 class="text-3xl font-extrabold">
	{page.status === 404 ? m.error_not_found() : m.error_generic()}
</h1>
<p class="mt-6">
	<a class="font-semibold text-accent underline" href={resolve('/')}>{m.back_today()}</a>
</p>
