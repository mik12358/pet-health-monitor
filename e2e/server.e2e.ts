import { expect, test } from '@playwright/test';

test('makes a backup on request', async ({ page }) => {
	await page.goto('/settings/backup');
	await page.getByRole('button', { name: 'Crea backup ora' }).click();
	await expect(page.getByRole('status')).toHaveText('Backup creato.');
	await expect(page.getByText('Ancora nessun backup.')).toHaveCount(0);
});

test('can be installed on a phone', async ({ page, request }) => {
	await page.goto('/settings/install');
	await expect(page.getByRole('link', { name: 'Scarica il certificato' })).toBeVisible();

	const manifest = (await (await request.get('/manifest.webmanifest')).json()) as {
		display: string;
		icons: { src: string }[];
	};
	expect(manifest.display).toBe('standalone');
	for (const icon of manifest.icons) {
		expect((await request.get(icon.src)).headers()['content-type']).toBe('image/png');
	}
});

test('hands out the public certificate, and only that', async ({ request }) => {
	test.skip(!process.env.BASE_URL, 'Caddy serves it');
	const text = await (await request.get('/certificate.crt')).text();
	expect(text).toContain('BEGIN CERTIFICATE');
	expect(text).not.toContain('PRIVATE KEY');
});
