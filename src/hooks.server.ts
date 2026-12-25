import type { ServerInit } from '@sveltejs/kit/hooks';
import { building } from '$app/env';
import { watch } from '#lib/server/music.ts';
import { start, stop } from '#lib/server/presence.ts';
import { warn } from '#lib/server/session.ts';

// Kept globally so that editing files in development replaces the listener instead of adding one.
const store = globalThis as { hangUp?: () => void; unwatch?: () => void };

export const init: ServerInit = () => {
	if (building) return;
	warn();
	start();
	if (store.hangUp) {
		process.off('sveltekit:shutdown', store.hangUp);
		store.unwatch?.();
	}
	const unwatch = (store.unwatch = watch());
	// Hang up on Discord and ListenBrainz when the server is told to stop, or it stands there saying "no, you hang up".
	process.on('sveltekit:shutdown', (store.hangUp = () => { stop(); unwatch(); }));
};
