import { error, json } from '@sveltejs/kit';
import { BETA } from '$app/env/public';
import { drift } from '#lib/server/branches.ts';
import type { RequestHandler } from './$types';

export const prerender = false;

/** How the beta branch compares with main, or null if GitHub won't say. Only the test site has any use for it. */
export const GET: RequestHandler = async () => {
	if (!BETA) error(404, 'Not found');
	return json(await drift(), { headers: { 'cache-control': 'no-store' } });
};
