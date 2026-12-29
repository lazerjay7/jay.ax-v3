<script lang="ts">
	import { onMount } from 'svelte';
	import { glide } from './glide.ts';
	import { portraits } from './photos.ts';

	let shown = $state(0);
	let hovered = $state(false);
	let focused = $state(false);
	const held = $derived(hovered || focused);
	const next = () => (shown = (shown + 1) % portraits.length);

	// Change every 6 seconds, but wait while someone is looking closely (flattering) or prefers less motion.
	$effect(() => {
		void shown;
		if (held || portraits.length < 2 || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
		const timer = setTimeout(next, 6000);
		return () => clearTimeout(timer);
	});

	let photo = $state<HTMLButtonElement>()!;
	const tilt = glide(90, 0.01, (x, y) => (photo.style.transform = `perspective(700px) rotateX(${y}deg) rotateY(${x}deg)`));
	onMount(() => tilt.stop);

	// Lean towards the cursor, at most 6 degrees either way.
	const lean = (e: PointerEvent) => {
		if (e.pointerType !== 'mouse') return;
		hovered = true;
		const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
		tilt.to(((e.clientX - r.left) / r.width - 0.5) * 12, (0.5 - (e.clientY - r.top) / r.height) * 12);
	};
	const rest = () => { tilt.to(0, 0); hovered = false; };
</script>

<div class="hold" role="presentation" onpointermove={lean} onpointerleave={rest}>
	<button
		class="photo"
		bind:this={photo}
		aria-label="Photo of Jay {portraits[shown]?.title ?? ''}. Show the next one"
		disabled={portraits.length < 2}
		onclick={next}
		onfocus={(e) => (focused = e.currentTarget.matches(':focus-visible'))}
		onblur={() => (focused = false)}
	>
		{#each portraits as p, i}<img src={p.src} alt="" class={{ shown: i === shown }} />{:else}<span>your photo</span>{/each}
	</button>
</div>

<style>
	.hold { animation: arrive 0.6s 0.25s var(--ease) backwards, float 6s 1s ease-in-out 3; }
	@keyframes float { 0%, 100% { translate: 0 0; } 25% { translate: 0 6px; } 75% { translate: 0 -6px; } }
	.photo {
		display: grid; place-items: center; width: 100%; padding: 0; font: inherit; color: inherit; cursor: pointer; aspect-ratio: 1.06; border-radius: 40px; overflow: hidden;
		background: var(--raised); border: 1px solid var(--line); will-change: transform;
	}
	.photo:disabled { cursor: default; }
	img { grid-area: 1 / 1; width: 100%; height: 100%; min-height: 0; object-fit: cover; opacity: 0; transition: opacity 0.9s ease; }
	.shown { opacity: 1; }
	@media (prefers-reduced-motion: reduce) { .photo { transform: none !important; } }
</style>
