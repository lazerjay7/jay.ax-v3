<script lang="ts">
	import { page } from '$app/state';

	const lost = $derived(page.status === 404);
</script>

<svelte:head><title>{page.status} | jay.ax</title></svelte:head>

<main id="main" class="arrive" tabindex="-1">
	<h1><span aria-hidden="true">///</span>{page.status}</h1>
	<p>{lost ? "There's no page here." : 'Something broke. Try again in a minute.'}</p>
	<a class="button" href="/">Back to the homepage</a>
</main>

<style>
	main { min-height: 100svh; width: min(90%, 40rem); margin-inline: auto; display: grid; align-content: center; justify-items: start; }
	h1 { font: 600 clamp(5rem, 20vw, 9rem) / 1 var(--display); letter-spacing: -0.075em; margin-bottom: 1.25rem; white-space: nowrap; }
	span { color: transparent; -webkit-text-stroke: 2px var(--brand); font-weight: 700; margin-right: 0.12em; }
	p { font-size: 1.15rem; margin-bottom: 2rem; }
</style>
