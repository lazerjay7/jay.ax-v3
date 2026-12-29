<script lang="ts">
	import Fill from './Fill.svelte';
	import type { Car } from './content.ts';
	import { photos as all } from './photos.ts';

	let { cars }: { cars: Car[] } = $props();
	let open = $state(0);
	const photos = $derived(cars.flatMap((c) => all.filter((p) => p.folder === c.folder).map((p) => ({ ...p, car: c.name }))));
	const full = $derived(photos[open] && `${photos[open].car}: ${photos[open].title}`);

	let dialog = $state<HTMLDialogElement>()!;
	const show = (src: string) => { open = photos.findIndex((p) => p.src === src); dialog.showModal(); };
	const turn = (by: number) => (open = (open + by + photos.length) % photos.length);
</script>

<div class={['cars arrive', { single: cars.length === 1 }]}>
	{#each cars as car}
		<article class="arrive">
			<div class="shots arrive">
				{#each photos.filter((p) => p.folder === car.folder) as p, i}
					<button onclick={() => show(p.src)} aria-label="Open {car.name}: {p.title}"><img src={p.small} srcset="{p.small} 480w, {p.large} 1200w" sizes={i ? '(max-width: 48rem) 30vw, 13rem' : '(max-width: 48rem) 90vw, 38rem'} alt="{car.name}, {p.title}" loading="lazy" /></button>
				{:else}
					<div class="slot">photo to come</div>
				{/each}
			</div>
			<div>
				<h2><Fill text={car.name} /></h2>
				{#if car.status}<p class="status">{car.status}</p>{/if}
				<p><Fill text={car.text} /></p>
				<dl>{#each car.specs as s}<div><dt>{s.label}</dt><dd><Fill text={s.value} /></dd></div>{/each}</dl>
				{#if car.extras}
					<h3>Extras</h3>
					<ul>{#each car.extras as e}<li>{e}</li>{/each}</ul>
				{/if}
			</div>
		</article>
	{/each}
</div>

{#if photos.length}
	<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
	<dialog
		bind:this={dialog}
		aria-label={full}
		onclick={(e) => e.target === dialog && dialog.close()}
		onkeydown={(e) => { if (e.key === 'ArrowRight') turn(1); if (e.key === 'ArrowLeft') turn(-1); }}
	>
		<div class="frame">
			<img src={photos[open].src} alt={full} />
			<div class="bar">
				<h2 aria-live="polite">{full}</h2>
				<button onclick={() => turn(-1)}>Back</button>
				<button onclick={() => turn(1)}>Next</button>
				<button onclick={() => dialog.close()}>Close</button>
			</div>
		</div>
	</dialog>
{/if}

<style>
	.cars { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 3.5rem 3rem; }
	.shots { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0.6rem; margin-bottom: 1.4rem; }
	.shots > * { aspect-ratio: 4 / 3; border-radius: 8px; overflow: hidden; }
	.shots > :first-child { grid-column: 1 / -1; aspect-ratio: 3 / 2; }
	.shots button { padding: 0; border: 0; cursor: zoom-in; background: var(--raised); }
	.shots img { display: block; width: 100%; height: 100%; object-fit: cover; }
	.slot { display: grid; place-items: center; background: var(--raised); border: 1px solid var(--line); }
	h2 { font-size: 1.5rem; letter-spacing: -0.06em; margin-bottom: 0.6rem; }
	.status { width: fit-content; margin-bottom: 0.7rem; padding: 0.15rem 0.7rem; border-radius: 8px; background: var(--brand); color: #fff; font-size: 0.875rem; }
	dl { display: grid; gap: 0.5rem; margin-top: 1.1rem; }
	dl div { display: grid; grid-template-columns: 6rem 1fr; }
	dd { margin: 0; color: var(--ink); }
	h3 { margin: 1.6rem 0 0.6rem; font-size: 1rem; line-height: 1.7; font-weight: 700; color: var(--ink); }
	ul { display: grid; gap: 0.35rem; margin: 0; padding-left: 1.1rem; }
	li::marker { color: var(--accent); }

	.frame { background: var(--bg); padding: 0.8rem; border-radius: 16px; width: min(92vw, 60rem); }
	.frame img { display: block; max-width: 100%; max-height: 72dvh; margin-inline: auto; border-radius: 8px; }
	.bar { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; padding-top: 0.8rem; }
	.bar h2 { flex: 1; font-size: 1.1rem; margin: 0; }
	.bar button { font: inherit; color: var(--ink); background: var(--raised); border: 0; border-radius: 10px; padding: 0.55rem 1rem; cursor: pointer; }

	/* One car on its own: pictures beside the details instead of an empty half */
	.single { grid-template-columns: minmax(0, 1fr); }
	.single article { display: grid; grid-template-columns: minmax(0, 3fr) minmax(0, 2fr); gap: 0 3rem; align-items: start; }

	@media (max-width: 48rem) { .cars, .single article { grid-template-columns: minmax(0, 1fr); } }
</style>
