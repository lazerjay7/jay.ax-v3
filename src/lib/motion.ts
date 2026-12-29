// Transitions for the music page. Svelte runs these itself, so the reduced motion rule in app.css can't reach them: `ms` does that job.
import { cubicInOut, cubicOut } from 'svelte/easing';
import { prefersReducedMotion } from 'svelte/motion';
import { slide, type TransitionConfig } from 'svelte/transition';

/** How long something should take: no time at all for people who'd rather things didn't move. */
export const ms = (n: number) => (prefersReducedMotion.current ? 0 : n);

/** Makes room for something, or closes the gap it leaves. */
export function open(node: Element): TransitionConfig {
	const { css, ...rest } = slide(node, { duration: ms(500), easing: cubicOut });
	return { ...rest, css: (t, u) => `${css!(t, u)}; opacity: ${t}` };
}

/** Comes up into place. Each `i` starts a little after the one before. */
export const rise = (_: Element, { i = 0, wait = 0 }: { i?: number; wait?: number } = {}): TransitionConfig => ({
	delay: ms(wait + i * 45), duration: ms(420), easing: cubicOut,
	css: (t, u) => `opacity: ${t}; translate: 0 ${u * 1.1}rem`
});

// A new cover is uncovered by three slashes crossing it, like the ones by the name. These three share their timing.
const SWEEP = { easing: cubicInOut };
const LEAN = 30; // how far a slash's top is ahead of its foot, as a percentage of the cover
const BARS = 36; // the width of all three. Matches .sweep in Music.svelte
const foot = (t: number) => -(BARS + LEAN) + t * (100 + BARS + LEAN); // from out of sight on the left to the far edge

/** The new cover, showing only behind the slashes. */
export const wipe = (_: Element): TransitionConfig => ({
	...SWEEP, duration: ms(900),
	css: (t) => `z-index: 1; clip-path: polygon(-1% 0, ${foot(t) + LEAN}% 0, ${foot(t)}% 100%, -1% 100%)`
});
/** The slashes themselves. */
export const sweep = (_: Element): TransitionConfig => ({
	...SWEEP, duration: ms(900),
	css: (t) => `visibility: visible; translate: ${((foot(t) + LEAN / 2) / BARS) * 100}% 0`
});
/** The old cover, dimming underneath. */
export const under = (_: Element): TransitionConfig => ({
	...SWEEP, duration: ms(900),
	css: (t) => `z-index: 0; filter: brightness(${0.4 + t * 0.6})`
});
