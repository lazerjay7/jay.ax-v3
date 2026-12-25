<script lang="ts">
	import type { Snippet } from 'svelte';

	// Everything a page other than the homepage shares.
	let { title, about, path, intro, children }: { title: string; about: string; path: string; intro?: string; children: Snippet } = $props();
	const url = $derived(`https://jay.ax${path}`);
	const heading = $derived(`${title} | jay.ax`);
</script>

<svelte:head>
	<title>{heading}</title>
	<meta name="description" content={about} />
	<link rel="canonical" href={url} />
	<meta name="theme-color" content="#c20605" />
	<meta property="og:type" content="website" />
	<meta property="og:site_name" content="jay.ax" />
	<meta property="og:title" content={heading} />
	<meta property="og:description" content={about} />
	<meta property="og:url" content={url} />
	<meta property="og:image" content="https://jay.ax/social-card.png" />
	<meta property="og:image:width" content="1200" />
	<meta property="og:image:height" content="630" />
	<meta property="og:image:alt" content="///jay in white on black, with red slashes" />
	<meta name="twitter:card" content="summary_large_image" />
</svelte:head>

<main id="main" tabindex="-1">
	<h1>{title}</h1>
	{#if intro}<p>{intro}</p>{/if}
	{@render children()}
</main>

<style>
	main { width: min(90%, 64rem); margin-inline: auto; padding: 9rem 0 6rem; }
	h1 { font-size: clamp(2.75rem, 8vw, 4.5rem); font-weight: 700; letter-spacing: -0.07em; margin-bottom: 2.5rem; }
	h1:has(+ p) { margin-bottom: 1rem; }
	p { margin-bottom: 3rem; }
	@media (max-width: 48rem) { main { padding: 5.5rem 0 8rem; } }
</style>
