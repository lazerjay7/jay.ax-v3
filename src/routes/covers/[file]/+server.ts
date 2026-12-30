import { error } from '@sveltejs/kit';
import { read } from '#lib/server/covers.ts';
import type { RequestHandler } from './$types';

export const prerender = false;

export const GET: RequestHandler = async ({ params, request }) => {
	// Safari won't touch a video unless it's cut into pieces, like a toddler with a sandwich.
	// It asks for "bytes=0-1", "bytes=500-" or "bytes=-500", the last 500.
	const [, from = '', to = ''] = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get('range') ?? '') ?? [];
	const partial = !!(from || to);
	const found = await read(params.file, (size) => {
		const start = from ? Number(from) : to ? Math.max(0, size - Number(to)) : 0;
		const end = from && to ? Math.min(size - 1, Number(to)) : size - 1;
		return start > end ? null : { start, end };
	});
	if (!found) error(404, 'Not found');
	const { body, part, size, type } = found;
	if (!part) return new Response(null, { status: 416, headers: { 'content-range': `bytes */${size}` } });
	return new Response(request.method === 'HEAD' ? null : body(), {
		status: partial ? 206 : 200,
		headers: {
			// The name is made from the picture's address, so it never changes.
			'content-type': type, 'cache-control': 'public, max-age=31536000, immutable', 'x-content-type-options': 'nosniff',
			'accept-ranges': 'bytes', 'content-length': String(part.end - part.start + 1),
			...(partial ? { 'content-range': `bytes ${part.start}-${part.end}/${size}` } : {})
		}
	});
};
