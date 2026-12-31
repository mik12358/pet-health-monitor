import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { readPhoto, savePhoto } from './photos.js';

it('accepts real images only and never reads outside its folder', () => {
	const dir = mkdtempSync(join(tmpdir(), 'pet-health-'));
	const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0]);
	const name = savePhoto(dir, jpeg);
	expect(readPhoto(dir, name ?? '')?.type).toBe('image/jpeg');
	expect(savePhoto(dir, new TextEncoder().encode('<svg onload="x">'))).toBeNull();
	expect(readPhoto(dir, '../pet-health.db')).toBeNull();
	rmSync(dir, { recursive: true });
});
