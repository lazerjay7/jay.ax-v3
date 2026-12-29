import { repo } from '#lib/content.ts';

export type Drift = { ahead: number; behind: number };

let last: Drift | null = null; // null until GitHub has answered once
let again = 0; // when to next ask
let asking: Promise<void> | undefined;

async function ask() {
	again = Date.now() + 120_000; // if this fails
	try {
		const res = await fetch(`https://api.github.com/repos/${repo}/compare/main...beta?per_page=1`, {
			headers: { 'user-agent': 'personal-site/1.0', accept: 'application/vnd.github+json' },
			signal: AbortSignal.timeout(5000)
		});
		if (!res.ok) throw new Error(`${res.status}`);
		const { ahead_by: ahead, behind_by: behind } = await res.json();
		if (!Number.isInteger(ahead) || !Number.isInteger(behind)) throw new Error('no counts');
		last = { ahead, behind };
		again = Date.now() + 600_000;
	} catch (e) {
		console.warn("GitHub wouldn't compare the branches:", e instanceof Error ? e.message : e);
	}
}

/** How many commits the beta branch is ahead of main, and behind it. GitHub allows 60 questions an hour, so an answer lasts 10 minutes. */
export async function drift() {
	if (Date.now() >= again) asking ??= ask().finally(() => (asking = undefined));
	await asking;
	return last;
}
