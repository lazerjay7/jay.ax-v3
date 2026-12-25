import { json } from '@sveltejs/kit';
import { age } from '#lib/server/age.ts';
import type { RequestHandler } from './$types';

export const prerender = false;

/** Exact age. The homepage is prebuilt, so it asks here and counts up from the answer. */
export const GET: RequestHandler = () => json(age(), { headers: { 'cache-control': 'no-store' } });
