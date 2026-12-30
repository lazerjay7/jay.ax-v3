import { randomBytes } from 'node:crypto';
import { error, redirect } from '@sveltejs/kit';
import { DISCORD_CLIENT_ID } from '$app/env/private';
import { enabled } from '#lib/server/session.ts';
import type { RequestHandler } from './$types';

export const prerender = false;

export const GET: RequestHandler = ({ cookies, url }) => {
	if (!enabled) error(503, 'Discord login is not set up');
	const state = randomBytes(24).toString('base64url');
	cookies.set('oauth_state', state, { path: '/auth/discord', httpOnly: true, sameSite: 'lax', maxAge: 600 });
	// Where to go afterwards. Only ever one of two places, so a link can't send anyone somewhere else.
	if (url.searchParams.get('for') === 'deploy') cookies.set('oauth_for', 'deploy', { path: '/auth/discord', httpOnly: true, sameSite: 'lax', maxAge: 600 });
	else cookies.delete('oauth_for', { path: '/auth/discord' });
	// "identify" gives the account's id and name only: no email, no servers.
	const query = new URLSearchParams({
		client_id: DISCORD_CLIENT_ID, response_type: 'code', scope: 'identify',
		redirect_uri: `${url.origin}/auth/discord/callback`, state
	});
	redirect(302, `https://discord.com/oauth2/authorize?${query}`, { external: ['https://discord.com'] });
};
