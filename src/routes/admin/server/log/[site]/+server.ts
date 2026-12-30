import { error } from '@sveltejs/kit';
import { containerLog } from '#lib/server/panel.ts';
import { ownerOnly } from '#lib/server/session.ts';
import type { RequestHandler } from './$types';

export const prerender = false;

/** The last 200 lines a site's container has logged. */
export const GET: RequestHandler = async ({ cookies, params }) => {
	ownerOnly(cookies);
	const text = await containerLog(params.site);
	if (text === null) error(404, 'Not Found');
	return new Response(text, { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'private, no-store' } });
};
