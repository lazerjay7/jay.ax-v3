import { createHmac, randomBytes } from 'node:crypto';
import { error, redirect } from '@sveltejs/kit';
import { DISCORD_CLIENT_SECRET } from '$app/env/private';
import { BETA } from '$app/env/public';
import { beta, home } from '#lib/content.ts';
import { enabled, getUser, isOwner, seal, setUser, unseal } from '#lib/server/session.ts';
import type { RequestHandler } from './$types';

export const prerender = false;

// Gets the owner into the beta site's admin page without another Discord login. The beta site sends them here on the real
// one, which sends them back with a pass. Login cookies aren't shared: every other site under jay.ax would be sent them too,
// and the beta site would need the secret that signs them.
//
// Both sites use the same Discord app, so they can both work this key out. It's no use for logging in to the real site.
const key = createHmac('sha256', DISCORD_CLIENT_SECRET).update('beta site login').digest();
const COOKIE = { path: '/auth/beta', httpOnly: true, sameSite: 'lax' } as const;

export const GET: RequestHandler = ({ cookies, url, setHeaders }) => {
	if (!enabled) error(404, 'Not Found');
	setHeaders({ 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' });

	if (!BETA) {
		const state = url.searchParams.get('state') ?? '';
		const user = getUser(cookies);
		if (!user || !isOwner(user) || !/^[\w-]{32}$/.test(state)) error(404, 'Not Found');
		redirect(302, `${beta}/auth/beta?pass=${seal({ ...user, state }, 30_000, key)}`, { external: [beta] });
	}

	const pass = url.searchParams.get('pass');
	if (!pass) {
		const state = randomBytes(24).toString('base64url');
		cookies.set('beta_state', state, { ...COOKIE, maxAge: 60 });
		redirect(302, `${home}/auth/beta?state=${state}`, { external: [home] });
	}
	// Only good for half a minute, and only in the browser that asked for it.
	const expected = cookies.get('beta_state');
	cookies.delete('beta_state', COOKIE);
	const user = unseal(pass, key);
	if (!expected || user?.state !== expected || !isOwner(user)) error(400, 'This login link has expired. Go back and try again.');
	setUser(cookies, user);
	redirect(302, '/admin');
};
