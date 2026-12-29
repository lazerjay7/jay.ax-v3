import { repo } from '#lib/content.ts';

export type Drift = { ahead: number; behind: number };

let last: Drift | null = null; // null until GitHub has answered once
let asked = 0; // when it was last asked
let failed = false; // and whether that went badly
let asking: Promise<void> | undefined;

async function ask() {
	asked = Date.now();
	try {
		const res = await fetch(`https://api.github.com/repos/${repo}/compare/main...beta?per_page=1`, {
			headers: { 'user-agent': 'personal-site/1.0', accept: 'application/vnd.github+json' },
			signal: AbortSignal.timeout(5000)
		});
		if (!res.ok) throw new Error(`${res.status}`);
		const { ahead_by: ahead, behind_by: behind } = await res.json();
		if (!Number.isInteger(ahead) || !Number.isInteger(behind)) throw new Error('no counts');
		last = { ahead, behind };
		failed = false;
	} catch (e) {
		failed = true;
		console.warn("GitHub wouldn't compare the branches:", e instanceof Error ? e.message : e);
	}
}

/**
 * How many commits the beta branch is ahead of main, and behind it. GitHub allows 60 questions an hour, so an answer lasts
 * 10 minutes. `now` is for someone pressing the button: it asks again unless that was done in the last 15 seconds, and gives
 * null rather than an old answer if GitHub won't say.
 */
export async function drift(now = false) {
	if (Date.now() - asked >= (now ? 15_000 : failed ? 120_000 : 600_000)) asking ??= ask().finally(() => (asking = undefined));
	await asking;
	return now && failed ? null : last;
}
