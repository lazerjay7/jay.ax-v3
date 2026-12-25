<script lang="ts">
	import { onMount } from 'svelte';
	import { glide } from './glide.ts';

	let ring = $state<HTMLDivElement>()!;
	let on = $state(false);
	let down = $state(false);
	let link = $state(false);

	let idle: ReturnType<typeof setTimeout>;

	const follow = glide(65, 0.1, (x, y) => (ring.style.transform = `translate3d(${x}px, ${y}px, 0)`));

	const move = (e: PointerEvent) => {
		if (e.pointerType !== 'mouse') return;
		follow.to(e.clientX, e.clientY, !on); // appear under the mouse rather than flying in
		link = !!(e.target as Element).closest?.('a, button');
		on = true;
		clearTimeout(idle);
		idle = setTimeout(() => (on = false), 1000);
	};

	onMount(() => () => { follow.stop(); clearTimeout(idle); });
</script>

<svelte:window onpointermove={move} onpointerdown={() => (down = true)} onpointerup={() => (down = false)} onpointercancel={() => (down = false)} />

<div class="ring" aria-hidden="true" bind:this={ring}>
	<span style:opacity={on ? 1 : 0} style:scale={down ? 0.7 : link ? 1.5 : 1}></span>
</div>

<style>
	.ring { position: fixed; z-index: 30; left: -16px; top: -16px; width: 32px; height: 32px; pointer-events: none; will-change: transform; }
	span {
		display: block; height: 100%; border-radius: 50%; border: 1.5px solid var(--accent);
		transition: scale 0.25s var(--ease), opacity 0.4s;
	}
	@media (pointer: coarse), (prefers-reduced-motion: reduce) { .ring { display: none; } }
</style>
