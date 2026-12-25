import { readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { error } from '@sveltejs/kit';
import { DATA_DIR } from '$app/env/private';
import * as book from '#lib/server/guestbook.ts';
import { search } from '#lib/server/lookups.ts';
import { all } from '#lib/server/plays.ts';
import { getUser, isOwner } from '#lib/server/session.ts';
import type { PageServerLoad } from './$types';

export const prerender = false;

const MOST = 200;

// New rows sit in the -wal file until SQLite tidies up, so it counts too.
const size = async (name: string) =>
	(await Promise.all([name, `${name}-wal`].map((n) => stat(join(DATA_DIR, n)).then((s) => s.size, () => 0)))).reduce((a, b) => a + b);

export const load: PageServerLoad = async ({ cookies, url, setHeaders }) => {
	// The same answer as a page that doesn't exist, so nobody else can tell it does.
	// Except you, reading this. Hello. It's still a 404.
	if (!isOwner(getUser(cookies))) error(404, 'Not Found');
	setHeaders({ 'cache-control': 'private, no-store' });

	const text = (url.searchParams.get('q') ?? '').trim().slice(0, 100);
	const { rows, total } = search(text, MOST);
	const covers = await readdir(join(DATA_DIR, 'covers')).catch(() => []);
	return {
		text, total,
		signatures: book.list('', true).map((s) => ({ ...s })),
		plays: all().map(({ listened_at, track_metadata: m }) => ({ at: listened_at, name: m.track_name, artist: m.artist_name, album: m.release_name ?? '' })),
		lookups: rows.map(({ key, value, at }) => {
			const [kind, ...rest] = key.split('\n');
			return { key, kind, name: rest.filter(Boolean).join(' / '), value: JSON.stringify(JSON.parse(value), null, 2), at };
		}),
		files: {
			guestbook: await size('guestbook.db'),
			music: await size('music.db'),
			covers: covers.filter((n) => n.endsWith('.jpg')).length,
			animated: covers.filter((n) => n.endsWith('.mp4')).length
		}
	};
};
