<script lang="ts">
	import { untrack } from 'svelte';

	// A large album cover. Its small copy shows first, then the large one fades in over it once it's all there.
	// The box around it needs `position: relative`. Wrap it in `{#key src}`, so that a different cover starts again.
	// `now` loads it even while it's out of sight.
	let { src, thumb, now = false }: { src: string; thumb?: string; now?: boolean } = $props();
	const loading = $derived(now ? 'eager' : 'lazy');
	const small = untrack(() => (thumb === src ? undefined : thumb)); // one that turns up later is no use by then
	let next = $state(!small); // time for the large one
	let seen = $state(false);
	let ready = $state(false);
</script>

{#if small}<img class={{ ready: seen }} {loading} src={small} alt="" onload={() => (next = seen = true)} onerror={() => (next = true)} />{/if}
{#if next}<img class={{ ready }} {loading} {src} alt="" onload={() => (ready = true)} />{/if}

<style>
	img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; opacity: 0; transition: opacity 0.3s ease; }
	.ready { opacity: 1; }
</style>
