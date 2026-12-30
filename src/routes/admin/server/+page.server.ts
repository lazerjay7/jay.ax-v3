import { history, status } from '#lib/server/panel.ts';
import { justLoggedIn, ownerOnly } from '#lib/server/session.ts';
import type { PageServerLoad } from './$types';

export const prerender = false;

export const load: PageServerLoad = async ({ cookies, setHeaders }) => {
	ownerOnly(cookies);
	setHeaders({ 'cache-control': 'private, no-store' });
	return { status: await status(), history: await history(), trusted: justLoggedIn(cookies) };
};
