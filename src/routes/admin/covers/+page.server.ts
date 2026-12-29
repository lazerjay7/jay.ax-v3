import { error } from '@sveltejs/kit';
import { all } from '#lib/server/covers.ts';
import { getUser, isOwner } from '#lib/server/session.ts';
import type { PageServerLoad } from './$types';

export const prerender = false;

export const load: PageServerLoad = async ({ cookies, url, setHeaders }) => {
	if (!isOwner(getUser(cookies))) error(404, 'Not Found'); // as in the admin page
	setHeaders({ 'cache-control': 'private, no-store' });
	const animated = url.searchParams.get('kind') === 'animated';
	return { animated, covers: await all(animated ? 'mp4' : 'jpg') };
};
