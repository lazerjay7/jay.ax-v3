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

<main id="main" class="arrive" tabindex="-1">
	<h1><span>{title}</span></h1>
	{#if intro}<p>{intro}</p>{/if}
	{@render children()}
</main>

<style>
	main { width: min(90%, 64rem); margin-inline: auto; padding: 9rem 0 6rem; }
	h1 { position: relative; width: fit-content; font-size: clamp(2.75rem, 8vw, 4.5rem); font-weight: 700; letter-spacing: -0.07em; margin-bottom: 2.5rem; animation: none; }
	/* Three slashes cross the title and uncover it, like the covers on the music page. Both parts have to keep in step. */
	h1 span { display: inline-block; animation: uncover 0.7s cubic-bezier(0.5, 0, 0.3, 1) backwards; }
	h1::after {
		content: ''; position: absolute; inset: -20% auto -20% 0; width: 0.55em; transform: skewX(-14deg); opacity: 0; pointer-events: none;
		background: linear-gradient(90deg, var(--brand) 20%, transparent 20% 40%, var(--brand) 40% 60%, transparent 60% 80%, var(--brand) 80%);
		animation: cross 0.7s cubic-bezier(0.5, 0, 0.3, 1);
	}
	@keyframes uncover {
		from { clip-path: polygon(-0.6em -20%, -0.2em -20%, -0.55em 120%, -0.6em 120%); }
		to { clip-path: polygon(-0.6em -20%, calc(100% + 0.6em) -20%, calc(100% + 0.25em) 120%, -0.6em 120%); }
	}
	@keyframes cross { from { left: -0.375em; opacity: 0; } 15%, 75% { opacity: 1; } to { left: calc(100% + 0.425em); opacity: 0; } }
	h1:has(+ p) { margin-bottom: 1rem; }
	p { margin-bottom: 3rem; }
	@media (max-width: 48rem) { main { padding: 5.5rem 0 8rem; } }
</style>
