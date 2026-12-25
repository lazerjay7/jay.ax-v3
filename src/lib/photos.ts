const me = import.meta.glob<string>('./photos/me/*.{jpg,jpeg,png,webp,avif}', { eager: true, query: '?url', import: 'default', caseSensitive: false });
const cars = import.meta.glob<string>('./photos/cars/*/*.{jpg,jpeg,png,webp,avif}', { eager: true, query: '?url', import: 'default', caseSensitive: false });
// Smaller copies made when the site is built. The full photo is only loaded in the viewer.
const small = import.meta.glob<string>('./photos/cars/*/*.{jpg,jpeg,png,webp,avif}', { eager: true, query: '?w=480&withoutEnlargement&format=webp', import: 'default', caseSensitive: false });
const large = import.meta.glob<string>('./photos/cars/*/*.{jpg,jpeg,png,webp,avif}', { eager: true, query: '?w=1200&withoutEnlargement&format=webp', import: 'default', caseSensitive: false });

// Filename order, with the filename as the caption.
const list = (files: Record<string, string>) =>
	Object.entries(files)
		.sort(([a], [b]) => a.localeCompare(b, 'en', { numeric: true }))
		.map(([path, src]) => {
			const [folder, file] = path.split('/').slice(-2);
			return { path, src, folder, title: file.replace(/\.\w+$/, '').replace(/^\d+[-_ ]+/, '').replace(/[-_]+/g, ' ') };
		});

export const portraits = list(me);
export const photos = list(cars).map((p) => ({ ...p, small: small[p.path], large: large[p.path] }));
