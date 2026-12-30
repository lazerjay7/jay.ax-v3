import { error, redirect } from '@sveltejs/kit';
import { DISCORD_CLIENT_ID, DISCORD_CLIENT_SECRET } from '$app/env/private';
import { enabled, setUser } from '#lib/server/session.ts';
import type { RequestHandler } from './$types';

export const prerender = false;

// Discord being slow or unreachable should give the same clear answer as Discord saying no.
const wait = () => AbortSignal.timeout(8000);
const json = (res: Response | null) => (res?.ok ? res.json().catch(() => null) : null);

export const GET: RequestHandler = async ({ cookies, url, fetch }) => {
	if (!enabled) error(503, 'Discord login is not set up');
	const expected = cookies.get('oauth_state');
	cookies.delete('oauth_state', { path: '/auth/discord' });
	const back = cookies.get('oauth_for') === 'deploy' ? '/admin/server' : '/#guestbook';
	cookies.delete('oauth_for', { path: '/auth/discord' });
	if (!expected || url.searchParams.get('state') !== expected) error(400, 'This login link has expired. Go back and try again.');

	const code = url.searchParams.get('code');
	if (!code) redirect(302, back); // they pressed Cancel on Discord. No hard feelings

	const token = await json(await fetch('https://discord.com/api/v10/oauth2/token', {
		method: 'POST', signal: wait(),
		body: new URLSearchParams({
			client_id: DISCORD_CLIENT_ID, client_secret: DISCORD_CLIENT_SECRET,
			grant_type: 'authorization_code', code, redirect_uri: `${url.origin}/auth/discord/callback`
		})
	}).catch(() => null));
	if (!token?.access_token) error(502, 'Discord did not accept the login. Go back and try again.');

	const me = await json(await fetch('https://discord.com/api/v10/users/@me', {
		headers: { authorization: `Bearer ${token.access_token}` }, signal: wait()
	}).catch(() => null));
	if (!me?.id) error(502, 'Discord did not answer. Go back and try again.');
	const { id, username, global_name } = me;

	// The Discord token is dropped here: only the id and name are kept.
	setUser(cookies, { id, name: global_name || username });
	redirect(302, back);
};
