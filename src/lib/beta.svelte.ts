import type { Drift } from './server/branches.ts';

/** How the beta branch compares with main, in words. Empty until it's known. */
export const branch = $state({ words: '', busy: false });

const words = ({ ahead, behind }: Drift) =>
	ahead && behind ? `${ahead} ahead, ${behind} behind main`
	: ahead ? `${ahead} ahead of main`
	: behind ? `${behind} behind main`
	: 'in sync with main';

async function get(method: string): Promise<Drift | null> {
	try {
		const res = await fetch('/api/beta', { method, signal: AbortSignal.timeout(10000) });
		return res.ok ? await res.json() : null;
	} catch {
		return null;
	}
}

export async function compare() {
	const drift = await get('GET');
	if (drift && !branch.busy) branch.words = words(drift); // otherwise it just says "beta"
}

/** For the button. Asks GitHub there and then, and says so if that didn't work. */
export async function recheck() {
	if (branch.busy) return;
	branch.busy = true;
	branch.words = 'checking...';
	const drift = await get('POST');
	branch.words = drift ? words(drift) : "couldn't ask GitHub";
	branch.busy = false;
}
