import { createHmac, timingSafeEqual } from 'node:crypto';
import type { Cookies } from '@sveltejs/kit';
import { DISCORD_CLIENT_ID, DISCORD_CLIENT_SECRET, SESSION_SECRET } from '$app/env/private';
import { discord } from '#lib/content.ts';

export type User = { id: string; name: string };

const NAME = 'session';
const DAYS = 30;

export const enabled = !!(DISCORD_CLIENT_ID && DISCORD_CLIENT_SECRET && SESSION_SECRET.length >= 32);

/** Says so in the log when a secret is set but unusable: otherwise the guestbook just stays in preview. */
export function warn() {
	if (SESSION_SECRET && SESSION_SECRET.length < 32) console.log('[guestbook] SESSION_SECRET is under 32 characters, so signing in is off');
}

export const isOwner = (user: User | null) => user?.id === discord.id;

const mac = (body: string) => createHmac('sha256', SESSION_SECRET).update(body).digest();

export function setUser(cookies: Cookies, user: User) {
	const body = Buffer.from(JSON.stringify({ ...user, until: Date.now() + DAYS * 864e5 })).toString('base64url');
	cookies.set(NAME, `${body}.${mac(body).toString('base64url')}`, {
		path: '/', httpOnly: true, sameSite: 'lax', maxAge: DAYS * 86400
	});
}

export function getUser(cookies: Cookies): User | null {
	const [body, sig] = (cookies.get(NAME) ?? '').split('.');
	if (!enabled || !body || !sig) return null;
	const given = Buffer.from(sig, 'base64url');
	const wanted = mac(body);
	if (given.length !== wanted.length || !timingSafeEqual(given, wanted)) return null;
	const { id, name, until } = JSON.parse(Buffer.from(body, 'base64url').toString());
	return until > Date.now() ? { id, name } : null;
}

export const clearUser = (cookies: Cookies) => cookies.delete(NAME, { path: '/' });
