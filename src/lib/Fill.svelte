<script lang="ts">
	let { text }: { text: string } = $props();
	let shut = $state(false); // closed with Escape, until the pointer or focus leaves
	// {b} becomes a dashed chip, [b|tip] a chip with a tooltip
	const parts = $derived(text.split(/(\{[^}]+\}|\[[^\]]+\])/).filter(Boolean).map((raw) => {
		const kind = raw[0] === '{' ? 'blank' : raw[0] === '[' ? 'chip' : 'text';
		const [label, tip = ''] = kind === 'text' ? [raw] : raw.slice(1, -1).split('|');
		return { kind, label, tip };
	}));
</script>

<svelte:window onkeydown={(e) => { if (e.key === 'Escape') shut = true; }} />

{#each parts as { kind, label, tip }}{#if kind === 'blank'}<span class="blank">{label}</span>{:else if kind === 'chip'}<button type="button" class={['chip', { shut }]} onpointerenter={() => (shut = false)} onpointerleave={() => (shut = false)} onblur={() => (shut = false)} onclick={() => (shut = false)} aria-label="{label}: {tip}">{label}<span class="tip" aria-hidden="true">{tip}</span></button>{:else}{label}{/if}{/each}

<style>
	.blank {
		border: 1.5px dashed var(--accent); border-radius: 6px; padding: 0 0.4em; color: var(--accent);
		box-decoration-break: clone; -webkit-box-decoration-break: clone;
	}
	.chip {
		position: relative; display: inline-block; font: inherit; line-height: 1.4; cursor: help;
		border: 0; border-radius: 7px; padding: 0.05em 0.5em; background: var(--raised); color: var(--accent);
	}
	.tip {
		position: absolute; z-index: 5; bottom: calc(100% + 0.4rem); left: 50%; translate: -50% 0.3rem;
		width: max-content; max-width: 13rem; padding: 0.4rem 0.7rem; border-radius: 8px;
		background: var(--brand); color: #fff; font-size: 0.85rem; line-height: 1.35;
		font-variant-numeric: tabular-nums; cursor: auto;
		visibility: hidden; opacity: 0; transition: opacity 0.15s, translate 0.15s, visibility 0.15s;
	}
	/* Bridges the gap, so the pointer can move onto the tip without it closing. */
	.tip::after { content: ''; position: absolute; inset: 100% 0 auto; height: 0.5rem; }
	.chip:hover .tip, .chip:focus .tip { visibility: visible; opacity: 1; translate: -50% 0; }
	.chip.shut .tip { visibility: hidden; opacity: 0; }

	/* On smaller screens the tip sits above the whole paragraph so it can't leave the screen. */
	@media (max-width: 72rem) {
		.chip { position: static; }
		.tip, .chip:hover .tip, .chip:focus .tip { left: 0; translate: 0 0; max-width: 100%; }
	}
</style>
