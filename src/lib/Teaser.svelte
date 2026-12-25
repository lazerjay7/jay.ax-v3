<script lang="ts">
	import type { Snippet } from 'svelte';

	let { title, text, href, button, children }: { title: string; text: string; href: string; button: string; children?: Snippet } = $props();
</script>

<div class="teaser">
	<div>
		<h2>{title}</h2>
		<p>{text}</p>
		<a class="button quiet" {href}>{button}</a>
	</div>
	{#if children}<div class="view">{@render children()}</div>{/if}
</div>

<style>
	.teaser { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 2rem 4rem; align-items: center; }
	h2 { margin-bottom: 1rem; }
	p { margin-bottom: 1.6rem; }
	.view :global(img) { display: block; width: 100%; aspect-ratio: 16 / 9; object-fit: cover; border-radius: 8px; }
	@media (max-width: 48rem) { .teaser { grid-template-columns: minmax(0, 1fr); } }
</style>
