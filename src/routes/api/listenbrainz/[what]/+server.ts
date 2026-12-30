import { error, json } from '@sveltejs/kit';
import { hasMusic } from '#lib/content.ts';
import { lend } from '#lib/server/music.ts';
import type { RequestHandler } from './$types';

export const prerender = false;

/** What this site last heard from ListenBrainz, for a test copy on the same server (see MUSIC_FROM). */
export const GET: RequestHandler = async ({ params, request, url }) => {
	// Traefik adds this to everything from outside.
	if (!hasMusic || request.headers.has('x-forwarded-for')) error(404, 'Not found');
	const answer = await lend(params.what, url.searchParams).catch(() => null);
	if (!answer) error(502, "ListenBrainz isn't answering");
	return json(answer, { headers: { 'cache-control': 'no-store' } });
};
