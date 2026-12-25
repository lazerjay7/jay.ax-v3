import { clearUser } from '#lib/server/session.ts';
import type { RequestHandler } from './$types';

export const prerender = false;

export const POST: RequestHandler = ({ cookies }) => {
	clearUser(cookies);
	return new Response(null, { status: 204 });
};
