<script lang="ts">
	import { prefersReducedMotion } from 'svelte/motion';
	import { timezone } from '#lib/content.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const format = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeZone: timezone });
	const size = (bytes: number) => (bytes < 1e6 ? `${Math.round(bytes / 1e3)} KB` : `${(bytes / 1e6).toFixed(1)} MB`);
	const about = (c: { size: number; at: number }) => `${size(c.size)}, saved ${format.format(c.at)}`;
	const total = $derived(data.covers.reduce((n, c) => n + c.size, 0));

	// Only videos on screen are loaded. The rest are let go, because browsers limit how many a page can have open.
	const near = (src: string) => (video: HTMLVideoElement) => {
		const still = prefersReducedMotion.current;
		const watch = new IntersectionObserver((seen) => {
			if (seen.at(-1)!.isIntersecting) {
				video.src = src;
				if (!still) video.play().catch(() => null); // scrolled away again, or low power mode
			} else if (video.hasAttribute('src')) {
				video.removeAttribute('src');
				video.load();
			}
		}, { rootMargin: '100px' });
		watch.observe(video);
		return () => watch.disconnect();
	};
</script>

<svelte:head>
	<title>covers | jay.ax</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<main id="main" class="arrive" tabindex="-1">
	<a class="back" href="/admin">← admin</a>
	<h1>covers</h1>
	<nav aria-label="Kind of cover">
		<a class={['button', data.animated && 'quiet']} href="/admin/covers" aria-current={data.animated ? undefined : 'page'}>Still</a>
		<a class={['button', !data.animated && 'quiet']} href="/admin/covers?kind=animated" aria-current={data.animated ? 'page' : undefined}>Animated</a>
		<span>{data.covers.length} stored, {size(total)}</span>
	</nav>
	<ul>
		{#each data.covers as c (c.src)}
			<li>
				{#if data.animated}
					<video {@attach near(c.src)} muted loop playsinline preload="metadata" controls={prefersReducedMotion.current} aria-label="Animated cover, {about(c)}"></video>
				{:else}
					<img loading="lazy" decoding="async" src={c.src} alt="Cover, {about(c)}" width="250" height="250" />
				{/if}
				<a href={c.src} target="_blank" aria-label="Open cover, {about(c)}">{size(c.size)}<time datetime={new Date(c.at).toISOString()}>{format.format(c.at)}</time></a>
			</li>
		{/each}
	</ul>
	{#if !data.covers.length}<p>No {data.animated ? 'animated ' : ''}covers stored yet.</p>{/if}
</main>

<style>
	main { width: min(90%, 64rem); margin-inline: auto; padding: 9rem 0 6rem; }
	.back { font-size: 0.875rem; text-underline-offset: 0.3em; }
	h1 { font-size: clamp(2.75rem, 8vw, 4.5rem); font-weight: 700; letter-spacing: -0.07em; margin: 1rem 0 2rem; }
	nav { display: flex; flex-wrap: wrap; align-items: center; gap: 0.75rem; margin-bottom: 2rem; font-size: 0.875rem; }
	ul { list-style: none; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(9rem, 1fr)); gap: 1.25rem; }
	li { position: relative; font-size: 0.75rem; }
	img, video { display: block; width: 100%; height: auto; aspect-ratio: 1; object-fit: cover; border-radius: 10px; background: var(--raised); margin-bottom: 0.4rem; }
	li a { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 0 0.5rem; text-decoration: none; }
	li a:hover { color: var(--accent); }
	/* Clicking a still opens it too. A video keeps its own clicks, for its controls. */
	img + a::before { content: ''; position: absolute; inset: 0; }
	@media (max-width: 48rem) { main { padding: 5.5rem 0 8rem; } ul { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1rem; } }
</style>
