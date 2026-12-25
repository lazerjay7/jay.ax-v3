import { json } from '@sveltejs/kit';
import { read } from '#lib/server/presence.ts';
import type { RequestHandler } from './$types';

export const prerender = false;

export const GET: RequestHandler = () => json(read(), { headers: { 'cache-control': 'no-store' } });
