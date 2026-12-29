<script lang="ts">
	import Fill from './Fill.svelte';
	import Rack from './Rack.svelte';
	import { homelab } from './content.ts';

	let selected = $state(0);
	const server = $derived(homelab.servers[selected]);
</script>

<div class="split arrive">
	<div class="intro">
		{#each homelab.intro as p}<p><Fill text={p} /></p>{/each}
	</div>
	<div class="rack">
		<p class="hint">Click a server to look inside.</p>
		<Rack servers={homelab.servers} slots={homelab.slots} bind:selected />
	</div>
	<div class="server">
		<h2>{server.name}</h2>
		<p>{server.note}</p>
		<dl>{#each server.specs as s}<div><dt>{s.label}</dt><dd><Fill text={s.value} /></dd></div>{/each}</dl>
	</div>
</div>
<dl class="facts">
	{#each homelab.facts as f}<div><dt>{f.label}</dt><dd><Fill text={f.value} /></dd></div>{/each}
</dl>

<style>
	.split {
		display: grid; grid-template: 'intro rack' auto 'server rack' 1fr / minmax(0, 1fr) minmax(0, 1.15fr);
		gap: 2.5rem 4rem; align-items: start; margin-bottom: 3.5rem;
	}
	.intro { grid-area: intro; line-height: 1.95; }
	.intro p { position: relative; }
	.rack { grid-area: rack; }
	.hint { margin-bottom: 0.8rem; font-size: 0.875rem; }
	.server { grid-area: server; }
	h2 { font-size: 1.25rem; letter-spacing: -0.05em; margin-bottom: 0.4rem; }
	.server dl { display: grid; gap: 0.5rem; margin-top: 1rem; }
	.server dl div { display: grid; grid-template-columns: 7rem 1fr; }
	dd { margin: 0; color: var(--ink); }
	.facts { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 2rem 2.5rem; }
	.facts dt { font-size: 0.875rem; color: var(--accent); }
	.facts dd { line-height: 1.6; }
	@media (max-width: 48rem) {
		.split { grid-template: 'intro' 'rack' 'server' / minmax(0, 1fr); }
		.facts { grid-template-columns: minmax(0, 1fr); gap: 1.25rem; }
	}
</style>
