<script lang="ts">
	import { afterNavigate, beforeNavigate } from '$app/navigation';
	import { page } from '$app/state';
	import { hasMusic } from './content.ts';

	const items = [
		{ label: 'home', href: '/' },
		{ label: 'homelab', href: '/homelab' },
		{ label: 'garage', href: '/garage' },
		...(hasMusic ? [{ label: 'music', href: '/music' }] : []),
		{ label: 'guestbook', href: '/#guestbook' }
	];

	let scrollY = $state(0);
	let section = $state('home'); // the part of the homepage being looked at

	// The homepage has a section for each item, so scrolling past one lights it up. `location` means it isn't the page itself.
	const current = (label: string, href: string) => {
		const at = page.url.pathname;
		if (at === '/') return section !== label ? undefined : label === 'home' ? 'page' : 'location';
		return at === href || (href === '/garage' && at === '/past-cars') ? 'page' : undefined;
	};

	// The last section to have passed the middle of the screen, so the gaps between them don't count.
	function look() {
		if (page.url.pathname !== '/') return;
		section = items.findLast(({ label }) => (document.getElementById(label)?.getBoundingClientRect().top ?? Infinity) < innerHeight / 2)?.label ?? 'home';
	}

	// Smooth scrolling is for moving around a page. A new page should simply start at the top.
	beforeNavigate(({ from, to, willUnload }) => {
		if (willUnload) return; // leaving the site: coming back with Back would find it still switched off
		if (from?.url.pathname !== to?.url.pathname) document.documentElement.style.scrollBehavior = 'auto';
	});
	afterNavigate(() => {
		requestAnimationFrame(() => (document.documentElement.style.scrollBehavior = ''));
		look();
	});
</script>

<svelte:window bind:scrollY onscroll={look} onresize={look} />

<nav class={{ scrolled: scrollY > 40 }} aria-label="Main">
	{#each items as { label, href }}
		<a {href} aria-current={current(label, href)}>{label}</a>
	{/each}
</nav>

<style>
	nav {
		position: fixed; z-index: 10; top: 0; left: 50%; translate: -50% 0;
		display: flex; justify-content: center; gap: 0.75rem;
		width: 44rem; padding: 1.1rem; border-radius: 16px; border: 1px solid transparent;
		transition: width 0.4s var(--ease), top 0.4s var(--ease), padding 0.4s var(--ease), background-color 0.4s;
	}
	nav.scrolled {
		top: 0.6rem; width: 37rem; padding: 0.35rem;
		background: color-mix(in srgb, var(--bg) 82%, transparent);
		backdrop-filter: blur(14px); border-color: var(--line);
	}
	nav a {
		position: relative; isolation: isolate; padding: 0.55rem 1.1rem; border-radius: 10px; white-space: nowrap;
		text-decoration: underline transparent; text-underline-offset: 0.35em; transition: color 0.3s, text-decoration-color 0.3s;
	}
	/* The highlight grows in behind the new item as it fades from the old one. */
	nav a::before { content: ''; position: absolute; z-index: -1; inset: 0; border-radius: inherit; background: var(--raised); opacity: 0; scale: 0.8; transition: opacity 0.3s, scale 0.3s var(--ease); }
	nav a[aria-current]::before { opacity: 1; scale: 1; }
	nav a:hover { color: var(--ink); }
	nav a[aria-current] { color: var(--ink); text-decoration-color: var(--accent); }
	@media (max-width: 48rem) {
		nav a { font-size: 0.8125rem; padding: 0.7rem 0.55rem; }
		nav, nav.scrolled {
			top: auto; bottom: 0; width: 100%; gap: 0; justify-content: space-evenly; border-radius: 0;
			padding: 0.5rem 0.25rem; background: var(--bg); border-color: var(--line) transparent transparent;
		}
	}
</style>
