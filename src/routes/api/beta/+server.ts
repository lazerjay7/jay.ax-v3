import { error, json } from '@sveltejs/kit';
import { BETA } from '$app/env/public';
import { drift } from '#lib/server/branches.ts';
import type { RequestHandler } from './$types';

export const prerender = false;

const answer = async (now: boolean) => {
	if (!BETA) error(404, 'Not found');
	return json(await drift(now), { headers: { 'cache-control': 'no-store' } });
};

/** How the beta branch compares with main, or null if GitHub won't say. Only the test site has any use for it. */
export const GET: RequestHandler = () => answer(false);
/** The same, but checks with GitHub first. */
export const POST: RequestHandler = () => answer(true);
