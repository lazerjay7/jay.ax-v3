<script lang="ts">
	import { timezone } from './content.ts';

	type Props = { title: string; points: [at: number, value: number][]; format: (n: number) => string; max?: number };
	let { title, points, format, max }: Props = $props();

	const W = 300, H = 80;
	const clock = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: timezone });

	const peak = $derived(points.reduce((m, p) => Math.max(m, p[1]), 0));
	const mean = $derived(points.reduce((n, p) => n + p[1], 0) / (points.length || 1));
	const top = $derived(max ?? (peak * 1.1 || 1));
	const first = $derived(points[0]?.[0] ?? 0);
	const span = $derived(Math.max((points.at(-1)?.[0] ?? 0) - first, 1));
	const x = (at: number) => ((at - first) / span) * W;
	const y = (value: number) => H - (Math.min(value, top) / top) * H;
	// Starts a new line after a gap, so it doesn't look like the server was measured while it was off.
	const path = $derived(points.map(([at, v], i) => `${i && at - points[i - 1][0] < 180_000 ? 'L' : 'M'}${x(at).toFixed(1)} ${y(v).toFixed(1)}`).join(''));

	let picked = $state<number | null>(null);
	const point = $derived(picked === null ? undefined : points[picked]);
	function pick(e: PointerEvent & { currentTarget: HTMLElement }) {
		const { left, width } = e.currentTarget.getBoundingClientRect();
		const at = first + ((e.clientX - left) / width) * span;
		let best = 0;
		for (let i = 1; i < points.length; i++) if (Math.abs(points[i][0] - at) < Math.abs(points[best][0] - at)) best = i;
		picked = best;
	}
</script>

<figure>
	<figcaption>
		<strong>{title}</strong>
		{#if point}<span>{clock.format(point[0])}, {format(point[1])}</span>
		{:else if points.length > 1}<span>average {format(mean)}, peak {format(peak)}</span>{/if}
	</figcaption>
	{#if points.length > 1}
		<div class="plot" role="img" aria-label="{title} since {clock.format(first)}: average {format(mean)}, peak {format(peak)}, now {format(points.at(-1)![1])}"
			onpointermove={pick} onpointerdown={pick} onpointerleave={() => (picked = null)}>
			<svg viewBox="0 0 {W} {H}" preserveAspectRatio="none" aria-hidden="true">
				{#each [0, 0.5, 1] as g}<line x1="0" x2={W} y1={g * H} y2={g * H} />{/each}
				<path d={path} />
			</svg>
			{#if point}<i class="cross" style:left="{(x(point[0]) / W) * 100}%"></i><i class="dot" style:left="{(x(point[0]) / W) * 100}%" style:top="{(y(point[1]) / H) * 100}%"></i>{/if}
		</div>
		<div class="ends" aria-hidden="true"><span>{clock.format(first)}</span><span>top line {format(top)}</span><span>now</span></div>
	{:else}<p>Measured once a minute. Come back in a bit.</p>{/if}
</figure>

<style>
	figure { padding: 1rem 1.25rem; border-radius: 10px; background: var(--raised); font-size: 0.75rem; min-width: 0; }
	figcaption { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 0 1rem; margin-bottom: 0.75rem; font-variant-numeric: tabular-nums; }
	strong { color: var(--ink); font-weight: 600; font-size: 0.8125rem; }
	.plot { position: relative; height: 5rem; touch-action: pan-y; cursor: crosshair; }
	svg { display: block; width: 100%; height: 100%; overflow: visible; }
	line { stroke: var(--line); stroke-width: 1; vector-effect: non-scaling-stroke; }
	path { fill: none; stroke: var(--accent); stroke-width: 2; stroke-linejoin: round; stroke-linecap: round; vector-effect: non-scaling-stroke; }
	i { position: absolute; pointer-events: none; }
	.cross { top: 0; bottom: 0; width: 1px; background: var(--soft); }
	.dot { width: 10px; height: 10px; margin: -5px; border-radius: 50%; background: var(--accent); border: 2px solid var(--raised); }
	.ends { display: flex; justify-content: space-between; margin-top: 0.4rem; }
	p { line-height: 1.5; }
</style>
