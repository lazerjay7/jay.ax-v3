<script lang="ts">
	import { bays } from './chassis.ts';

	// Numbers of the bays to highlight, and of the ones with no drive in.
	let { lit = [], empty = [] }: { lit?: number[]; empty?: number[] } = $props();
</script>

<!-- A 1U server from the front: eight drive bays laid out like a DL360, vents and the status light. -->
<svg viewBox="0 0 440 52" fill="none" stroke="var(--brand)" stroke-width="2" aria-hidden="true">
	<rect x="1" y="1" width="438" height="50" rx="4" />
	{#each bays as [column, row], i}
		<rect class={{ lit: lit.includes(i + 1), empty: empty.includes(i + 1) }} x={14 + column * 76} y={8 + row * 20} width="70" height="16" rx="2" />
		{#if !empty.includes(i + 1)}<circle class="disk" style:--i={i} cx={76 + column * 76} cy={16 + row * 20} r="2.5" />{/if}
	{/each}
	{#each { length: 14 }, i}<path d="M{244 + i * 10} 22 {250 + i * 10} 10" />{/each}
	<circle class="power" cx="420" cy="26" r="5" />
</svg>

<style>
	svg { display: block; width: 100%; }
	rect { transition: fill 0.15s, stroke 0.15s; }
	.lit { fill: color-mix(in srgb, var(--accent) 35%, transparent); stroke: var(--accent); }
	.empty { stroke-width: 1.25; stroke-dasharray: 3 4; }
	.disk, .power { fill: var(--accent); stroke: none; }
	.disk { animation: busy 2.6s calc(var(--i) * -0.7s) ease-in-out 8; } /* then stays lit */
	@keyframes busy { 0%, 60%, 100% { opacity: 1; } 75% { opacity: 0.25; } }
</style>
