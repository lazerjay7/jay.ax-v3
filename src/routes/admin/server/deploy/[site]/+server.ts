import { error, json } from '@sveltejs/kit';
import { ask, jobLog } from '#lib/server/panel.ts';
import { getUser, justLoggedIn, ownerOnly } from '#lib/server/session.ts';
import type { RequestHandler } from './$types';

export const prerender = false;

const NO: Record<string, [number, string]> = {
	busy: [409, 'Something is already being deployed or restarted. Wait for it to finish.'],
	wait: [429, 'That was only just deployed. Give it a minute.'],
	unknown: [404, 'Not Found']
};

/** What the newest deploy has logged since last time. */
export const GET: RequestHandler = async ({ cookies, params, url }) => {
	ownerOnly(cookies);
	const [from, run] = ['from', 'run'].map((n) => Number(url.searchParams.get(n) ?? 0));
	if (![from, run].every((n) => Number.isSafeInteger(n) && n >= 0)) error(400, 'Bad place to read from');
	const log = await jobLog('deploy', params.site, from, run);
	if (!log) error(404, 'Not Found');
	return json(log, { headers: { 'cache-control': 'private, no-store' } });
};

export const POST: RequestHandler = async ({ cookies, params, request, url }) => {
	ownerOnly(cookies);
	// The cookie isn't enough. Browsers also send it when another site under jay.ax asks, and those aren't all as careful.
	if (request.headers.get('origin') !== url.origin) error(403, 'Deploy from the admin page');
	if (!justLoggedIn(cookies)) error(401, 'Log in again to deploy');
	const answer = await ask('deploy', params.site);
	console.log(`[panel] ${getUser(cookies)?.name} asked to deploy ${params.site.slice(0, 40)}: ${answer}`);
	if (answer === 'started') return new Response(null, { status: 202, headers: { 'cache-control': 'no-store' } });
	error(...(NO[answer] ?? [502, "The server couldn't start it. Try from a terminal."]));
};
