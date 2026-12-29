<script lang="ts">
	import { onMount } from 'svelte';
	import '../app.css';
	import { BETA } from '$app/env/public';
	import { branch, compare, recheck } from '#lib/beta.svelte.ts';
	import Cursor from '#lib/Cursor.svelte';
	import Nav from '#lib/Nav.svelte';
	import ThemeToggle from '#lib/ThemeToggle.svelte';
	import Version from '#lib/Version.svelte';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	onMount(() => { if (BETA) compare(); });
</script>

<svelte:head>
	<link rel="icon" href="/favicon.svg" type="image/svg+xml" />
</svelte:head>

<a class="skip" href="#main">Skip to content</a>
{#if BETA}<button class="beta" title="Check again" onclick={recheck}>beta{#if branch.words}<span>{branch.words}</span>{/if}</button>{/if}
<Cursor />
<ThemeToggle />
<Nav />
{@render children()}
<footer><Version /><a href="/privacy">privacy</a></footer>

<style>
	/* Sits in the space every page leaves at the bottom. */
	:global(body) { position: relative; }
	/* Only on the test site. Mirrors the theme button in the other corner. */
	.beta { position: fixed; z-index: 11; top: 1.1rem; left: 1.25rem; display: flex; align-items: center; gap: 0.6rem; min-height: 44px; padding: 0 0.9rem; border: 0; border-radius: 12px; font: inherit; letter-spacing: inherit; font-size: 0.875rem; font-weight: 600; background: var(--brand); color: #fff; cursor: pointer; }
	.beta:hover { background: #a30504; }
	.beta span { font-weight: 400; }
	@media (max-width: 64rem) { .beta { position: absolute; } }
	/* The menu or the theme button is in the way at these sizes. The changelog still says. */
	@media (max-width: 24rem), (min-width: 48.01rem) and (max-width: 79.99rem) { .beta span { display: none; } }
	footer { position: absolute; bottom: 1.75rem; left: 50%; translate: -50%; width: min(90%, 64rem); display: flex; gap: 1.5rem; font-size: 0.8125rem; pointer-events: none; }
	/* The padding makes it easier to tap, like the version. */
	footer a { padding: 0.6rem; margin: -0.6rem; pointer-events: auto; text-underline-offset: 0.3em; }
	footer a:hover { color: var(--accent); }
	@media (max-width: 48rem) { footer { bottom: 5.5rem; } } /* above the menu */
</style>
