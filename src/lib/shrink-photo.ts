const SIDE = 640;

/**
 * Crops a chosen photo to a small square before it is sent. This also drops what the phone hides
 * in the file, such as where the photo was taken. If the browser cannot read it, the file stays.
 */
export async function shrinkPhoto(input: HTMLInputElement): Promise<string | undefined> {
	const file = input.files?.[0];
	if (!file) return;
	try {
		const image = await createImageBitmap(file);
		const side = Math.min(image.width, image.height);
		const canvas = document.createElement('canvas');
		canvas.width = canvas.height = Math.min(SIDE, side);
		canvas
			.getContext('2d')
			?.drawImage(
				image,
				(image.width - side) / 2,
				(image.height - side) / 2,
				side,
				side,
				0,
				0,
				canvas.width,
				canvas.height
			);
		const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', 0.85));
		if (!blob) return;
		const files = new DataTransfer();
		files.items.add(new File([blob], 'photo.jpg', { type: 'image/jpeg' }));
		input.files = files.files;
		return URL.createObjectURL(blob);
	} catch {
		return undefined;
	}
}
