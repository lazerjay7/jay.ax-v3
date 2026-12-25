<script lang="ts">
	import { sineInOut, linear } from 'svelte/easing';
	import { prefersReducedMotion, Tween } from 'svelte/motion';
	import Chassis from './Chassis.svelte';
	import Server from './Server.svelte';
	import { bays, chassis } from './chassis.ts';
	import type { RackServer } from './content.ts';

	let { servers, slots, selected = $bindable() }: { servers: RackServer[]; slots: number; selected: number } = $props();
	const SLOT = 52; // height of one slot, where the rack is 440 wide
	let open = $state(-1);
	let array = $state(-1); // the drive array being pointed at, in the open server

	const travel = $derived(servers.map(() => new Tween(0, { easing: linear })));
	const move = (i: number, to: number, time: number) =>
		travel[i].set(to, { duration: prefersReducedMotion.current ? 0 : time * Math.abs(to - travel[i].current) });
	const part = (t: number, from: number, to: number) => sineInOut(Math.min(1, Math.max(0, (t - from) / (to - from))));

	let mouse = false; // whether the last press on a drive came from a mouse
	let turn = 0;
	async function toggle(i: number) {
		const mine = ++turn;
		selected = i;
		array = -1;
		open = open === i ? -1 : i;
		if (open === -1) return move(i, 0, 750);
		// Put any other server back before this one comes out. Pulling out two at once is how real racks end up on the floor.
		await Promise.all(servers.map((_, other) => (other !== i && travel[other].current > 0 ? move(other, 0, 500) : null)));
		if (mine === turn) move(i, 1, 1000);
	}

	// The tray is the inside with the front below it. In the rack only the front shows, and the rest is clipped away.
	function pose(server: RackServer, i: number) {
		const t = travel[i].current;
		const { depth } = chassis[server.model];
		const lift = Math.max(0, (i + 1 - slots) * SLOT + depth);
		const out = part(t, 0, 0.7);
		const percent = (n: number) => `${(n / (depth + SLOT)) * 100}%`;
		return {
			t, out, lid: part(t, 0.55, 1),
			shift: percent(-depth + (depth - lift) * out),
			hidden: percent(depth * (1 - out))
		};
	}
</script>

<div class="rack">
	{#each servers as server, i}
		{const p = $derived(pose(server, i))}
		<div class={['slot', { out: p.t > 0, moving: p.t > 0 && p.t < 1 }]}>
			<div class="tray" style:transform="translateY({p.shift})" style:clip-path="inset({p.hidden} -4rem -4rem)">
				<div class="shadow" style:opacity={p.out}></div>
				<div class="body" id="server-{i}" inert={open !== i}>
					<Chassis {server} bind:array={() => (open === i ? array : -1), (a) => (array = a)} />
					<div class="lid" style:transform="translateY({p.lid * -101}%)"><span>{server.name}</span></div>
				</div>
				<button type="button" class="front" aria-expanded={open === i} aria-controls="server-{i}" aria-label="{server.name}, look inside" onclick={() => toggle(i)}>
					<Server lit={open === i ? server.arrays[array]?.bays : []} empty={server.arrays.flatMap((a) => (a.empty ? a.bays : []))} />
					<span class="name" aria-hidden="true">{server.name}</span>
				</button>
				<!-- Once it's out, the drives on the front can be pointed at. A mouse click still pushes the server back in. -->
				<div class="bays" inert={open !== i}>
					{#each server.arrays as a, n}
						{#each a.bays as bay}
							{const [column, row] = $derived(bays[bay - 1])}
							<button
								type="button" aria-label="Bay {bay}, {a.name}: {a.text}"
								style:left="{((12 + column * 76) / 440) * 100}%" style:top="{((6 + row * 20) / SLOT) * 100}%"
								onpointermove={() => (array = n)} onpointerleave={() => (array = -1)}
								onfocus={() => (array = n)} onblur={() => (array = -1)}
								onpointerdown={(e) => (mouse = e.pointerType === 'mouse')} onkeydown={() => (mouse = false)}
								onclick={() => (mouse ? toggle(i) : (array = n))}
							></button>
						{/each}
					{/each}
				</div>
			</div>
		</div>
	{/each}
	{#each { length: Math.max(0, slots - servers.length) }}<div class="slot"></div>{/each}
</div>

<style>
	.rack {
		--post: 1.25rem;
		padding: 0.75rem var(--post); border: 2px solid var(--line); border-radius: 10px;
		background:
			radial-gradient(circle, var(--field) 2px, transparent 2.5px) left / var(--post) 1.1rem repeat-y,
			radial-gradient(circle, var(--field) 2px, transparent 2.5px) right / var(--post) 1.1rem repeat-y,
			var(--bg);
	}
	.slot { position: relative; aspect-ratio: 440 / 52; background: var(--raised); box-shadow: inset 0 0 0 0.5px var(--line); }
	.slot.out { z-index: 1; }
	.tray { position: absolute; inset: 0 0 auto; pointer-events: none; }
	.moving .tray { will-change: transform, clip-path; }
	.shadow { position: absolute; inset: 0; border-radius: 4px; box-shadow: 0 18px 32px -4px rgb(12 8 9 / 0.55); }
	.body { position: relative; overflow: hidden; visibility: hidden; }
	.out .body { visibility: visible; }
	.out:not(.moving) .body { pointer-events: auto; }
	.lid {
		position: absolute; z-index: 3; inset: 0; display: grid; place-items: center; padding: 1rem; text-align: center;
		background: var(--raised); border: 2px solid var(--brand); color: var(--soft);
	}
	.front { position: relative; display: block; width: 100%; padding: 0; border: 0; border-radius: 4px; background: var(--bg); cursor: pointer; pointer-events: auto; transition: background-color 0.2s; }
	.front:hover { background: var(--raised); }
	/* Shows which server it is before it's clicked. Hidden once it's out, so it never covers the drives. */
	.name {
		position: absolute; top: 50%; right: 9%; translate: 0.4rem -50%; padding: 0.2rem 0.7rem; border-radius: 8px;
		background: var(--bg); border: 1px solid var(--accent); color: var(--accent); font: 600 0.85rem/1.4 var(--body); letter-spacing: -0.02em;
		pointer-events: none; opacity: 0; transition: opacity 0.15s, translate 0.15s;
	}
	.slot:not(.out) .front:focus-visible .name { opacity: 1; translate: 0 -50%; }
	@media (hover: hover) { .slot:not(.out) .front:hover .name { opacity: 1; translate: 0 -50%; } }
	.bays { position: absolute; inset: auto 0 0; aspect-ratio: 440 / 52; }
	.bays button { position: absolute; width: calc(74 / 440 * 100%); height: calc(20 / 52 * 100%); padding: 0; border: 0; border-radius: 4px; background: none; cursor: help; }
	.bays button:focus-visible { outline-offset: 0; }
	.out:not(.moving) .bays button { pointer-events: auto; }
	.front:focus-visible { z-index: 1; outline-offset: 2px; }
</style>
