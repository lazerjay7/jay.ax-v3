/**
 * Eases a point towards a moving target, once per frame. Use this for anything that follows the
 * mouse: a CSS transition would restart on every mouse event, and Safari then stalls and
 * jumps, because Safari.
 * `ms` is the time taken to cover about two thirds of the gap.
 */
export function glide(ms: number, near: number, draw: (x: number, y: number) => void) {
	let to = { x: 0, y: 0 };
	let at = { x: 0, y: 0 };
	let frame = 0;
	let last = 0;

	function step(now: number) {
		// Based on real time, so it feels the same at 60 and 120 frames a second.
		const part = 1 - Math.exp(-Math.min(Math.max(now - last, 0), 50) / ms);
		last = now;
		at.x += (to.x - at.x) * part;
		at.y += (to.y - at.y) * part;
		const there = Math.hypot(to.x - at.x, to.y - at.y) < near;
		if (there) at = { ...to };
		draw(at.x, at.y);
		frame = there ? 0 : requestAnimationFrame(step);
	}

	return {
		/** Head for a point, or go straight there with `jump`. */
		to(x: number, y: number, jump = false) {
			to = { x, y };
			if (jump) at = { x, y };
			if (frame) return;
			last = performance.now();
			frame = requestAnimationFrame(step);
		},
		stop() {
			cancelAnimationFrame(frame);
			frame = 0;
		}
	};
}
