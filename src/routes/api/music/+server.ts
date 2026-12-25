import { error, json } from '@sveltejs/kit';
import { hasMusic } from '#lib/content.ts';
import { ranges } from '#lib/music.ts';
import { recent, top } from '#lib/server/music.ts';
import type { RequestHandler } from './$types';

export const prerender = false;

/** Recent songs, or with `?top=this_month` the top albums and artists. */
export const GET: RequestHandler = async ({ url }) => {
	if (!hasMusic) error(404, 'Not found');
	const asked = url.searchParams.get('top');
	const range = ranges.find((r) => r === asked);
	if (asked !== null && !range) error(400, 'Unknown period');
	const data = await (range ? top(range) : recent()).catch(() => null);
	if (!data) error(502, "ListenBrainz isn't answering");
	return json(data, { headers: { 'cache-control': 'no-store' } });
};
