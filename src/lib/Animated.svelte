<script lang="ts">
	import { prefersReducedMotion } from 'svelte/motion';

	// An animated album cover, which fades in over the still one behind it. The box around it needs `position: relative`.
	let { src }: { src: string } = $props();
	let playing = $state(false);
</script>

{#if !prefersReducedMotion.current}
	<!-- If it can't play, such as in a phone's low power mode, the still cover stays. -->
	<video {src} class={{ playing }} onplaying={() => (playing = true)} autoplay muted loop playsinline disablepictureinpicture aria-hidden="true" tabindex="-1"></video>
{/if}

<style>
	video { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; opacity: 0; transition: opacity 0.6s ease; pointer-events: none; }
	.playing { opacity: 1; }
</style>
