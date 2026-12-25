<script lang="ts">
	import { onMount } from 'svelte';

	const modes = ['auto', 'light', 'dark'] as const;
	const says = { auto: 'auto, matching your device', light: 'light', dark: 'dark' };
	let mode = $state<(typeof modes)[number]>('auto');

	onMount(() => {
		try {
			const saved = localStorage.getItem('theme');
			if (saved === 'light' || saved === 'dark') mode = saved;
		} catch {}
	});

	// All three are drawn and the CSS picks one, so a saved theme shows correctly before this script loads.
	const next = () => {
		mode = modes[(modes.indexOf(mode) + 1) % modes.length];
		const apply = () => {
			if (mode === 'auto') delete document.documentElement.dataset.theme;
			else document.documentElement.dataset.theme = mode;
		};
		// Cross-fade where the browser can.
		if (document.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches) document.startViewTransition(apply);
		else apply();
		try {
			if (mode === 'auto') localStorage.removeItem('theme');
			else localStorage.setItem('theme', mode);
		} catch {}
	};
</script>

<button onclick={next} aria-label="Theme: {says[mode]}. Press to change." title="Theme: {says[mode]}">
	<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
		<g class="light">
			<circle cx="12" cy="12" r="4" /><path d="M12 2v2m0 16v2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
		</g>
		<g class="dark">
			<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z" stroke-linejoin="round" />
		</g>
		<g class="auto">
			<circle cx="12" cy="12" r="9" /><path d="M12 3a9 9 0 0 1 0 18Z" fill="currentColor" />
		</g>
	</svg>
	{#each modes as m}<span class={m}>{m}</span>{/each}
</button>

<style>
	button {
		position: fixed; z-index: 11; top: 1.1rem; right: 1.25rem; display: flex; align-items: center; gap: 0.5rem;
		font: inherit; font-size: 0.875rem; color: var(--ink); background: var(--raised);
		border: 1px solid var(--line); border-radius: 12px; padding: 0.6rem 0.8rem; min-height: 44px; cursor: pointer;
	}
	.light, .dark, :global(:root[data-theme]) .auto { display: none; }
	:global(:root[data-theme='light']) .light, :global(:root[data-theme='dark']) .dark { display: inline; }
	button:hover { background: var(--line); }
	@media (max-width: 64rem) { button { position: absolute; } }
</style>
