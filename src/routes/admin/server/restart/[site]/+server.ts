import { error, json } from '@sveltejs/kit';
import { ask, jobLog } from '#lib/server/panel.ts';
import { getUser, ownerOnly } from '#lib/server/session.ts';
import type { RequestHandler } from './$types';

export const prerender = false;

const NO: Record<string, [number, string]> = {
	busy: [409, 'Something is already being deployed or restarted. Wait for it to finish.'],
	unknown: [404, 'Not Found']
};

/** What the newest restart has logged since last time. */
export const GET: RequestHandler = async ({ cookies, params, url }) => {
	ownerOnly(cookies);
	const [from, run] = ['from', 'run'].map((n) => Number(url.searchParams.get(n) ?? 0));
	if (![from, run].every((n) => Number.isSafeInteger(n) && n >= 0)) error(400, 'Bad place to read from');
	const log = await jobLog('restart', params.site, from, run);
	if (!log) error(404, 'Not Found');
	return json(log, { headers: { 'cache-control': 'private, no-store' } });
};

/** Unlike a deploy this doesn't need a fresh login: nothing new gets to run. */
export const POST: RequestHandler = async ({ cookies, params, request, url }) => {
	ownerOnly(cookies);
	// Browsers also send the cookie when another site under jay.ax asks.
	if (request.headers.get('origin') !== url.origin) error(403, 'Restart from the admin page');
	const answer = await ask('restart', params.site);
	console.log(`[panel] ${getUser(cookies)?.name} asked to restart ${params.site.slice(0, 40)}: ${answer}`);
	if (answer === 'started') return new Response(null, { status: 202, headers: { 'cache-control': 'no-store' } });
	error(...(NO[answer] ?? [502, "The server couldn't start it. Try from a terminal."]));
};
