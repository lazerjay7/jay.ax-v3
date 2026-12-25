import { error, json } from '@sveltejs/kit';
import * as book from '#lib/server/guestbook.ts';
import { enabled, getUser, isOwner } from '#lib/server/session.ts';
import type { RequestHandler } from './$types';

export const prerender = false;

const none = () => new Response(null, { status: 204 });
const GONE = 'That signature has already gone or changed.';

export const GET: RequestHandler = ({ cookies, setHeaders }) => {
	setHeaders({ 'cache-control': 'no-store' });
	if (!enabled) return json({ enabled });
	const user = getUser(cookies);
	const owner = isOwner(user);
	return json({
		enabled,
		me: user && { name: user.name, owner },
		total: book.count(user?.id ?? '', owner),
		// Discord ids stay on the server.
		entries: book.list(user?.id ?? '', owner).map((r) => ({
			id: r.id, name: r.name, message: r.message, path: r.path, waiting: !r.approved, mine: r.discord_id === user?.id
		}))
	});
};

export const POST: RequestHandler = async ({ cookies, request }) => {
	const user = getUser(cookies);
	if (!user) error(401, 'Log in with Discord first');
	const body = await request.json().catch(() => null);
	const name = typeof body?.name === 'string' ? body.name.trim() : '';
	const message = typeof body?.message === 'string' ? body.message.trim() : '';
	const path = typeof body?.path === 'string' ? body.path : '';
	if (!name || name.length > 40) error(400, 'Add a name of up to 40 characters');
	if (message.length > 120) error(400, 'Keep the message under 120 characters');
	if (path.length > 15000 || !/^[ML\d. ]*$/.test(path)) error(400, 'That signature is too detailed. Clear it and try a simpler one');
	book.sign(user.id, name, message, path, isOwner(user));
	return none();
};

const readId = async (request: Request) => {
	const id = (await request.json().catch(() => null))?.id;
	if (!Number.isInteger(id)) error(400, 'Missing signature id');
	return id as number;
};

export const PATCH: RequestHandler = async ({ cookies, request }) => {
	if (!isOwner(getUser(cookies))) error(403, 'Only the site owner can approve signatures');
	if (!book.approve(await readId(request))) error(404, GONE);
	return none();
};

export const DELETE: RequestHandler = async ({ cookies, request }) => {
	const user = getUser(cookies);
	if (!user) error(401, 'Log in with Discord first');
	if (!book.remove(await readId(request), user.id, isOwner(user))) error(404, GONE);
	return none();
};
