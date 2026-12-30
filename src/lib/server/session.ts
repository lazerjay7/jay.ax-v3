import { createHmac, timingSafeEqual } from 'node:crypto';
import { error, redirect, type Cookies } from '@sveltejs/kit';
import { ADMIN_IDS, DISCORD_CLIENT_ID, DISCORD_CLIENT_SECRET, SESSION_SECRET } from '$app/env/private';
import { BETA } from '$app/env/public';
import { discord } from '#lib/content.ts';

export type User = { id: string; name: string };

const NAME = 'session';
const DAYS = 30;

export const enabled = !!(DISCORD_CLIENT_ID && DISCORD_CLIENT_SECRET && SESSION_SECRET.length >= 32);

/** Says so in the log when a secret is set but unusable: otherwise the guestbook just stays in preview. */
export function warn() {
	if (SESSION_SECRET && SESSION_SECRET.length < 32) console.log('[guestbook] SESSION_SECRET is under 32 characters, so signing in is off');
}

/** Me, or anyone in ADMIN_IDS. They can do everything I can: see the admin pages, approve signatures and deploy. */
export const isOwner = (user: User | null) => !!user && (user.id === discord.id || ADMIN_IDS.includes(user.id));

const mac = (body: string, key: string | Buffer) => createHmac('sha256', key).update(body).digest();

/** Signs something so that it can be handed to a browser and trusted when it comes back. */
export function seal(data: object, ms: number, key: string | Buffer) {
	const body = Buffer.from(JSON.stringify({ ...data, until: Date.now() + ms })).toString('base64url');
	return `${body}.${mac(body, key).toString('base64url')}`;
}

/** What was sealed, or null if it has run out or been tampered with. */
export function unseal(text: string, key: string | Buffer) {
	const [body, sig] = text.split('.');
	if (!enabled || !body || !sig) return null;
	const given = Buffer.from(sig, 'base64url');
	const wanted = mac(body, key);
	if (given.length !== wanted.length || !timingSafeEqual(given, wanted)) return null;
	const data = JSON.parse(Buffer.from(body, 'base64url').toString());
	return data.until > Date.now() ? data : null;
}

export function setUser(cookies: Cookies, { id, name }: User) {
	cookies.set(NAME, seal({ id, name }, DAYS * 864e5, SESSION_SECRET), {
		path: '/', httpOnly: true, sameSite: 'lax', maxAge: DAYS * 86400
	});
}

export function getUser(cookies: Cookies): User | null {
	const user = unseal(cookies.get(NAME) ?? '', SESSION_SECRET);
	return user && { id: user.id, name: user.name };
}

const RECENT = 10 * 60_000;

/** Whether they logged in during the last 10 minutes. A login lasts 30 days, which is too long to trust with a deploy. */
export function justLoggedIn(cookies: Cookies) {
	const until = unseal(cookies.get(NAME) ?? '', SESSION_SECRET)?.until ?? 0;
	return Date.now() - (until - DAYS * 864e5) < RECENT;
}

/** For the admin pages. Anyone else gets the same answer as a page that doesn't exist, so nobody can tell it does. */
export function ownerOnly(cookies: Cookies) {
	if (isOwner(getUser(cookies))) return;
	if (BETA && enabled) redirect(302, '/auth/beta'); // the real site might know who this is
	error(404, 'Not Found');
}

export const clearUser = (cookies: Cookies) => cookies.delete(NAME, { path: '/' });
