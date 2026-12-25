<script lang="ts">
	import '../app.css';
	import Cursor from '#lib/Cursor.svelte';
	import Nav from '#lib/Nav.svelte';
	import ThemeToggle from '#lib/ThemeToggle.svelte';
	import Version from '#lib/Version.svelte';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();
</script>

<svelte:head>
	<link rel="icon" href="/favicon.svg" type="image/svg+xml" />
</svelte:head>

<a class="skip" href="#main">Skip to content</a>
<Cursor />
<ThemeToggle />
<Nav />
{@render children()}
<footer><Version /><a href="/privacy">privacy</a></footer>

<style>
	/* Sits in the space every page leaves at the bottom. */
	:global(body) { position: relative; }
	footer { position: absolute; bottom: 1.75rem; left: 50%; translate: -50%; width: min(90%, 64rem); display: flex; gap: 1.5rem; font-size: 0.8125rem; pointer-events: none; }
	/* The padding makes it easier to tap, like the version. */
	footer a { padding: 0.6rem; margin: -0.6rem; pointer-events: auto; text-underline-offset: 0.3em; }
	footer a:hover { color: var(--accent); }
	@media (max-width: 48rem) { footer { bottom: 5.5rem; } } /* above the menu */
</style>
