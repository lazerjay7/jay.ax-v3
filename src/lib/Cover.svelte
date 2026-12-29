<script lang="ts">
	import { untrack } from 'svelte';

	// A large album cover. Its small copy shows first, then the large one fades in over it once it's all there.
	// The box around it needs `position: relative`. Wrap it in `{#key src}`, so that a different cover starts again.
	let { src, thumb }: { src: string; thumb?: string } = $props();
	const small = untrack(() => (thumb === src ? undefined : thumb)); // one that turns up later is no use by then
	let next = $state(!small); // time for the large one
	let ready = $state(!small);
</script>

{#if small}<img loading="lazy" src={small} alt="" onload={() => (next = true)} onerror={() => (next = true)} />{/if}
{#if next}<img class={['full', { ready }]} loading="lazy" {src} alt="" onload={() => (ready = true)} />{/if}

<style>
	img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
	.full { opacity: 0; transition: opacity 0.3s ease; }
	.ready { opacity: 1; }
</style>
