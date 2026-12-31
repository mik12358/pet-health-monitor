import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const types = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' } as const;
type Extension = keyof typeof types;

/** Recognises an image from its first bytes. The name and type sent by a browser can be wrong. */
export function imageExtension(bytes: Uint8Array): Extension | null {
	const text = (from: number, to: number) => String.fromCharCode(...bytes.subarray(from, to));
	if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'jpg';
	if (bytes[0] === 0x89 && text(1, 4) === 'PNG') return 'png';
	if (text(0, 4) === 'RIFF' && text(8, 12) === 'WEBP') return 'webp';
	return null;
}

/** Returns the new file name, or null when the file is not a supported image. */
export function savePhoto(dataDir: string, bytes: Uint8Array): string | null {
	const extension = imageExtension(bytes);
	if (!extension) return null;
	const folder = join(dataDir, 'photos');
	mkdirSync(folder, { recursive: true });
	const name = `${crypto.randomUUID()}.${extension}`;
	writeFileSync(join(folder, name), bytes);
	return name;
}

const validName = /^[0-9a-f-]{36}\.(jpg|png|webp)$/;

export function readPhoto(dataDir: string, name: string) {
	const extension = validName.exec(name)?.[1] as Extension | undefined;
	if (!extension) return null;
	try {
		return { bytes: readFileSync(join(dataDir, 'photos', name)), type: types[extension] };
	} catch {
		return null;
	}
}

export function removePhoto(dataDir: string, name: string) {
	if (validName.test(name)) rmSync(join(dataDir, 'photos', name), { force: true });
}
