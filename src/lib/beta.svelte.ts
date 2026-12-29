import type { Drift } from './server/branches.ts';

/** How the beta branch compares with main, in words. Empty until it's known. */
export const branch = $state({ words: '' });

const words = ({ ahead, behind }: Drift) =>
	ahead && behind ? `${ahead} ahead, ${behind} behind main`
	: ahead ? `${ahead} ahead of main`
	: behind ? `${behind} behind main`
	: 'in sync with main';

export async function compare() {
	try {
		const res = await fetch('/api/beta', { signal: AbortSignal.timeout(10000) });
		const drift: Drift | null = res.ok ? await res.json() : null;
		if (drift) branch.words = words(drift);
	} catch {} // it just says "beta"
}
