import { all } from '#lib/server/covers.ts';
import { ownerOnly } from '#lib/server/session.ts';
import type { PageServerLoad } from './$types';

export const prerender = false;

export const load: PageServerLoad = async ({ cookies, url, setHeaders }) => {
	ownerOnly(cookies);
	setHeaders({ 'cache-control': 'private, no-store' });
	const animated = url.searchParams.get('kind') === 'animated';
	return { animated, covers: await all(animated ? 'mp4' : 'jpg') };
};
