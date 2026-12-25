<script lang="ts">
	import Fill from './Fill.svelte';
	import { bays, chassis, fitted, type Shape } from './chassis.ts';
	import type { RackServer } from './content.ts';
	// thank you claude
	// A server from above with its lid off. Pointing at, focusing or tapping a part shows its tooltip.
	// `array` is the drive array being pointed at, here or on the front.
	let { server, array = $bindable(-1) }: { server: RackServer; array?: number } = $props();
	const { depth, shapes: all } = $derived(chassis[server.model] as { depth: number; shapes: Shape[] });
	const shapes = $derived(all.flatMap((s) => (s.kind === 'drives' ? split(s) : [s])));
	let active = $state(-1);
	const shown = $derived(active >= 0 || array < 0 ? active : shapes.findIndex((s) => s.array === array));
	const point = (i: number) => {
		active = i;
		array = shapes[i]?.array ?? -1;
	};

	// Splits the row of drives into one piece per array, with whatever is left in pieces of its own.
	function split(row: Shape) {
		const step = row.w / row.count!;
		const pieces: Shape[] = [];
		for (let column = 0; column < row.count!; column++) {
			const owner = server.arrays.findIndex((a) => a.bays.some((bay) => bays[bay - 1][0] === column));
			const last = pieces.at(-1);
			if (last?.array === owner) {
				last.count!++;
				last.w += step;
			} else pieces.push({ ...row, x: row.x + column * step, w: step, count: 1, array: owner });
		}
		return pieces;
	}

	// Tips open towards the middle, so they stay inside the server.
	const place = (s: Shape) => {
		const middle = (s.x + s.w / 2) / 440;
		return [s.y + s.h / 2 < depth / 2 ? 'below' : 'above', middle < 0.38 ? 'start' : middle > 0.62 ? 'end' : 'centre'];
	};
	const plain = (text: string) => text.replace(/[{}]/g, '');
</script>

<svelte:window onkeydown={(e) => { if (e.key === 'Escape') point(-1); }} />

<div class="inside" style:aspect-ratio="440 / {depth}">
	{#each shapes as s, i}
		{const part = $derived(server.arrays[s.array ?? -1] ?? server.parts[s.id])}
		{const n = $derived(s.count ?? 1)}
		{#if part}
			<button
				type="button" class={['part', s.kind, { active: shown === i || (array >= 0 && s.array === array) }]} aria-label="{part.name}: {plain(part.text)}"
				style:left="{(s.x / 440) * 100}%" style:top="{(s.y / depth) * 100}%"
				style:width="{(s.w / 440) * 100}%" style:height="{(s.h / depth) * 100}%"
				onpointermove={() => point(i)} onpointerleave={() => point(-1)}
				onfocus={() => point(i)} onblur={() => point(-1)} onclick={() => point(i)}
			>
				<svg viewBox="0 0 {s.w} {s.h}" aria-hidden="true">
					{#if s.kind === 'cpu' && server.heatsinks === 'pipes'}
						<!-- High-performance: four heat pipes come out towards the fans and split into a block of fins on each side.
						     Drawn with the pipes at the top, then flipped. -->
						<g transform="matrix(1 0 0 -1 0 {s.h})">
							<path d="M18 24H58V40H76V120H58V144H18V120H0V40H18Z" />
							{#each { length: 18 }, f}{const x = $derived(4 + f * 4)}<path class="fine" d={x > 18 && x < 58 ? `M${x} 28V140` : `M${x} 44V116`} />{/each}
							{#each [9, 67] as cx}{#each [29, 132] as cy}<circle class="fine" {cx} {cy} r="5" /><circle class="dot" {cx} {cy} r="1.5" />{/each}{/each}
							{#each ['', 'matrix(-1 0 0 1 76 0)'] as transform}
								<g {transform}>
									<path class="pipe" d="M33 23V-6Q33-21 18-21H-5M26 23V-2Q26-14 14-14H-5" />
									<rect x="-36" y="-26" width="30" height="17" rx="1" />
									{#each { length: 6 }, f}<path class="fine" d="M{-32 + f * 4.4} -23V-12" />{/each}
								</g>
							{/each}
						</g>
					{:else if s.kind === 'cpu' && server.heatsinks === 'handle'}
						<!-- Gen8: no screws. A frame around the fins, with a handle at the fan end to lift it out. -->
						<rect x="0" y="0" width="76" height="144" rx="2" />
						<path class="fine" d="M0 8H76" />
						{#each { length: 14 }, f}<path class="fine" d="M{5.5 + f * 5} 11V97" />{/each}
						{#each [28, 54, 80] as y}<path class="band" d="M3 {y}H73" />{/each}
						<path class="fine" d="M0 100H76M0 118H76" />
						<rect class="fine" x="8" y="104" width="60" height="10" rx="4" />
						<path d="M0 122H76" />
						<rect class="fine" x="33" y="128" width="10" height="10" rx="1" /><circle class="dot" cx="38" cy="133" r="2" />
					{:else if s.kind === 'cpu'}
						<!-- Regular: one block of fins, notched for the four screws. -->
						<path d="M0 0H7V22H23V0H53V22H69V0H76V144H69V122H53V144H23V122H7V144H0Z" />
						{#each { length: 12 }, f}{const x = $derived(5 + f * 6)}<path class="fine" d={x > 23 && x < 53 ? `M${x} 4V140` : `M${x} 27V117`} />{/each}
						{#each [15, 61] as cx}{#each [10, 134] as cy}<circle class="fine" {cx} {cy} r="5" /><circle class="dot" {cx} {cy} r="1.5" />{/each}{/each}
					{:else if s.kind === 'memory'}
						{const step = $derived(s.w / n)}
						{#each { length: n }, d}
							<rect class={{ empty: !fitted((s.first ?? 0) + d, server.sticks) }} x={d * step + 2} y="1" width={step - 4} height={s.h - 2} rx="1" />
						{/each}
					{:else if s.kind === 'fans'}
						{const space = $derived(s.gap ? 24 : 0)}
						{const step = $derived((s.w - space) / n)}
						{#each { length: n }, f}
							{const x = $derived(f * step + (f >= (s.gap ?? n) ? space : 0))}
							<rect x={x + 2} y="1" width={step - 4} height={s.h - 2} rx="4" />
							<g transform="translate({x + step / 2} {s.h / 2})">
								<circle class="fine" r="21" />
								<g class="blades">{#each { length: 5 }, b}<path class="fine" transform="rotate({b * 72})" d="M0-5Q10-9 6-19" />{/each}</g>
								<circle class="dot" r="4" />
							</g>
						{/each}
					{:else if s.kind === 'drives'}
						{const bare = $derived(server.arrays[s.array ?? -1]?.empty)}
						{const step = $derived(s.w / n)}
						{#each { length: n }, d}
							<rect class={{ empty: bare }} x={d * step + 1} y="1" width={step - 4} height={s.h - 2} rx="3" />
							{#if !bare}
								<rect class="fine" x={d * step + 9} y="10" width={step - 20} height={s.h - 32} rx="2" />
								<circle class="dot" cx={(d + 1) * step - 11} cy={s.h - 10} r="2.5" />
							{/if}
						{/each}
					{:else if s.kind === 'power'}
						{const step = $derived(s.w / n)}
						{#each { length: n }, p}
							<rect x={p * step + 1} y="1" width={step - 6} height={s.h - 2} rx="3" />
							<circle class="fine" cx={(p + 0.5) * step - 2} cy="32" r="19" />
							{#each { length: 5 }, v}<path class="fine" d="M{p * step + 12} {68 + v * 10}H{(p + 1) * step - 16}" />{/each}
						{/each}
					{:else if s.kind === 'chip'}
						<rect x="10" y="10" width={s.w - 20} height={s.h - 20} rx="2" />
						{#each { length: 4 }, p}<path class="fine" d="M{16 + p * 8} 3v7m0 {s.h - 20}v7M3 {16 + p * 8}h7m{s.w - 20} 0h7" />{/each}
					{:else}
						<rect x="1" y="1" width={s.w - 2} height={s.h - 2} rx="3" />
						<rect class="fine" x={s.w * 0.3} y={s.h * 0.28} width={s.w * 0.4} height={s.h * 0.42} rx="2" />
						<path class="fine" d="M10 {s.h - 8}H{s.w - 10}" />
					{/if}
				</svg>
			</button>
			<div
				class={['tip', ...place(s), { show: shown === i }]} aria-hidden="true"
				style:--x="{((s.x + s.w / 2) / 440) * 100}%" style:--left="{(s.x / 440) * 100}%" style:--right="{100 - ((s.x + s.w) / 440) * 100}%"
				style:--top="{(s.y / depth) * 100}%" style:--bottom="{((s.y + s.h) / depth) * 100}%"
			><strong>{part.name}</strong><Fill text={part.text} /></div>
		{/if}
	{/each}
</div>

<style>
	.inside { position: relative; background: var(--raised); border: solid var(--brand); border-width: 2px 2px 0; }
	.part { position: absolute; padding: 0; border: 0; border-radius: 4px; background: none; color: var(--field); cursor: help; transition: color 0.15s, background-color 0.15s; }
	.part.active { color: var(--accent); background: color-mix(in srgb, var(--brand) 14%, transparent); }
	.part:focus-visible { outline-offset: 1px; }
	svg { display: block; width: 100%; height: 100%; overflow: visible; fill: none; stroke: currentColor; stroke-width: 2; }
	.fine { stroke-width: 1.25; }
	.dot { fill: currentColor; stroke: none; }
	.pipe { stroke-width: 4; }
	.band { stroke-width: 3.5; }
	.empty { stroke-width: 1; stroke-dasharray: 3 4; opacity: 0.6; }
	.active .blades { animation: spin 0.9s linear infinite; }
	@keyframes spin { to { transform: rotate(1turn); } }

	.tip {
		position: absolute; z-index: 2; width: max-content; max-width: min(17rem, 90%); padding: 0.6rem 0.8rem; border-radius: 8px;
		background: var(--bg); border: 1px solid var(--accent); color: var(--ink); font-size: 0.85rem; line-height: 1.45;
		pointer-events: none; visibility: hidden; opacity: 0; transition: opacity 0.15s, visibility 0.15s;
	}
	.tip.show { visibility: visible; opacity: 1; }
	.tip strong { display: block; color: var(--accent); }
	.above { bottom: calc(100% - var(--top) + 0.4rem); }
	.below { top: calc(var(--bottom) + 0.4rem); }
	.start { left: var(--left); }
	.end { right: var(--right); }
	.centre { left: var(--x); translate: -50% 0; }
	@media (max-width: 48rem) { .tip { inset-inline: 0.5rem; width: auto; max-width: none; translate: 0 0; } }
</style>
