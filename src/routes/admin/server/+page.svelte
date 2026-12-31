<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { refreshAll } from '$app/navigation';
	import Chart from '#lib/Chart.svelte';
	import { timezone } from '#lib/content.ts';
	import type { Container, Job, Log, Site } from '#lib/panel.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const status = $derived(data.status);
	const server = $derived(status?.server);
	const upkeep = $derived(status?.upkeep);
	const series = (i: 1 | 2 | 3) => data.history.map((m): [number, number] => [m[0], m[i]]);

	const format = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: timezone });
	const bytes = (n: number) => {
		const i = n < 1000 ? 0 : Math.min(4, Math.floor(Math.log(n) / Math.log(1024)));
		return `${(n / 1024 ** i).toFixed(i && n / 1024 ** i < 100 ? 1 : 0)} ${['B', 'KB', 'MB', 'GB', 'TB'][i]}`;
	};
	const percent = (n: number) => `${n.toFixed(n < 10 ? 1 : 0)}%`;
	const speed = (n: number) => `${bytes(n)}/s`;

	let now = $state(Date.now());
	const ago = (at: number) => {
		const s = Math.max(0, Math.round((now - at) / 1000));
		const d = Math.floor(s / 86400), h = Math.floor(s / 3600) % 24, m = Math.floor(s / 60) % 60;
		return d ? `${d}d ${h}h` : h ? `${h}h ${m}m` : m ? `${m}m` : `${s}s`;
	};
	const old = $derived(status ? now - status.at > 60_000 : false);

	const doing = (c: Container) => {
		const since = c.since ? ` ${ago(c.since)}` : '';
		if (c.status !== 'running') return c.up ? c.status : `${c.status}${since}`;
		return c.health === 'unhealthy' || c.health === 'starting' ? `${c.health}${since}` : `up${since}`;
	};
	// 143 is being asked to stop, not a crash.
	const bad = (c: Container) => c.health === 'unhealthy' && c.up || c.status === 'dead' || c.status === 'restarting' || (!c.up && ![0, 143].includes(c.code));

	const daysLeft = (s: Site) => (s.certificate ? Math.floor((s.certificate - now) / 864e5) : null);
	const fine = (s: Site) => !!s.answers && s.answers.code >= 200 && s.answers.code < 400;
	const behind = (s: Site) => s.deployed && s.latest && s.deployed.commit !== s.latest;

	// --- Logs ---

	type Shown = { site: Site; kind: Job | 'container'; run: number; next: number; lines: string[]; ended: string | null; lost: boolean };
	let shown = $state<Shown | null>(null);
	let terminal = $state<HTMLElement>();
	let confirming = $state('');
	let asking = $state('');
	let problem = $state<{ id: string; words: string } | null>(null);
	const running = $derived(!!shown && shown.kind !== 'container' && !shown.ended);

	async function add(text: string) {
		if (!shown || !text) return;
		const follow = !terminal || terminal.scrollHeight - terminal.scrollTop - terminal.clientHeight < 60; // unless they've scrolled up to read
		shown.lines = [...shown.lines, ...text.replace(/\n$/, '').split('\n')].slice(-5000);
		await tick();
		if (follow && terminal) terminal.scrollTop = terminal.scrollHeight;
	}

	const fetchLog = async (kind: Job, id: string, from: number, run: number): Promise<Log | null> => {
		try {
			const res = await fetch(`/admin/server/${kind}/${id}?from=${from}&run=${run}`, { signal: AbortSignal.timeout(8000) });
			return res.ok ? await res.json() : null;
		} catch {
			return null;
		}
	};

	let watching = 0; // goes up each time a different log is opened, which stops the last one
	async function watch(site: Site, kind: Job = 'deploy') {
		const me = ++watching;
		shown = { site, kind, run: 0, next: 0, lines: [], ended: null, lost: false };
		if (kind === 'restart') tick().then(() => terminal?.closest('section')?.scrollIntoView({ block: 'nearest' })); // it's below the list
		while (me === watching && shown) {
			const log = await fetchLog(kind, site.id, shown.next, shown.run);
			if (me !== watching) return;
			// Deploying or restarting this site restarts the server that's answering, so losing it for a moment is normal.
			shown.lost = !log;
			if (log) {
				if (log.run !== shown.run) shown.lines = [];
				shown.run = log.run;
				shown.next = log.next;
				await add(log.text);
				if (log.ended) {
					shown.ended = log.ended;
					refreshAll().catch(() => null);
					return;
				}
			}
			await new Promise((r) => setTimeout(r, 1000));
		}
	}

	async function read(site: Site) {
		const me = ++watching;
		const text = await fetch(`/admin/server/log/${site.id}`).then((r) => (r.ok ? r.text() : null)).catch(() => null);
		if (me !== watching) return;
		shown = { site, kind: 'container', run: 0, next: 0, lines: [], ended: '0', lost: false };
		await add(text === null ? "Couldn't get the log." : text || 'Nothing logged yet.');
		if (terminal) terminal.scrollTop = terminal.scrollHeight;
	}

	async function start(site: Site, kind: Job) {
		confirming = '';
		problem = null;
		asking = `${kind} ${site.id}`;
		try {
			const res = await fetch(`/admin/server/${kind}/${site.id}`, { method: 'POST' });
			if (res.ok) watch(site, kind);
			else {
				problem = { id: site.id, words: (await res.json().catch(() => null))?.message ?? "That didn't work." };
				if (res.status === 401) refreshAll();
			}
		} catch {
			problem = { id: site.id, words: "Couldn't reach the server." };
		}
		asking = '';
	}

	const look = (line: string) =>
		/^\| == /.test(line) ? 'step' : line.startsWith('| ') || line === '|' ? 'detail' : /^\s*✓/.test(line) ? 'good' : /^\s*✗/.test(line) ? 'bad' : '';
	const words = (line: string) => line.replace(/^\| (== )?|^\|$/, '');

	onMount(() => {
		const clock = setInterval(() => (now = Date.now()), 1000);
		const again = setInterval(() => { if (!document.hidden) refreshAll().catch(() => null); }, 10_000);
		// Picks up a deploy that's still going, such as after reloading the page.
		(async () => {
			for (const site of data.status?.sites.filter((s) => s.deploys) ?? []) {
				const log = await fetchLog('deploy', site.id, 0, 0);
				if (log && !log.ended && !shown) return watch(site);
			}
		})();
		return () => { clearInterval(clock); clearInterval(again); watching++; };
	});
</script>

<svelte:head>
	<title>server | jay.ax</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<main id="main" class="arrive" tabindex="-1">
	<a class="back" href="/admin">← admin</a>
	<h1>server</h1>

	{#if !status}
		<p>This copy of the site isn't connected to the server.</p>
	{:else}
		{#if old}<p class="warning" role="status">The server stopped reporting {ago(status.at)} ago, so this is out of date.</p>{/if}
		{#if status.problem}<p class="warning" role="status">Docker isn't answering: {status.problem}</p>{/if}

		{#if server}
			<dl>
				<div><dt>CPU</dt><dd>{percent(server.cpu)}</dd><small>load {server.load.map((n) => n.toFixed(1)).join(', ')} on {server.cores} cores</small></div>
				<div><dt>Memory</dt><dd>{percent((server.memory.used / server.memory.total) * 100)}</dd><small>{bytes(server.memory.used)} of {bytes(server.memory.total)}</small></div>
				<div><dt>Disk</dt><dd>{percent((server.disk.used / server.disk.total) * 100)}</dd><small>{bytes(server.disk.used)} of {bytes(server.disk.total)}</small></div>
				<div><dt>Network</dt><dd>{speed(server.network.in + server.network.out)}</dd><small>{speed(server.network.in)} in, {speed(server.network.out)} out</small></div>
				<div><dt>Up for</dt><dd>{ago(server.since)}</dd><small>{upkeep?.restart ? 'needs a restart to finish updating' : 'no restart needed'}</small></div>
				<div><dt>Updates</dt><dd>{upkeep?.updates?.all ?? '?'}</dd><small>{upkeep?.updates ? `${upkeep.updates.security} for security` : 'not known'}</small></div>
			</dl>
		{/if}
		{#if upkeep?.failed?.length}<p class="warning">Failed services: {upkeep.failed.join(', ')}</p>{/if}

		<div class="charts">
			<Chart title="CPU" points={series(1)} format={percent} max={100} />
			<Chart title="Memory" points={series(2)} format={percent} max={100} />
			<Chart title="Network" points={series(3)} format={speed} />
		</div>

		<h2>Sites</h2>
		<ul class="sites">
			{#each status.sites as s (s.id)}
				<li>
					<div class="about">
						<h3><a href={s.url} target="_blank" rel="noreferrer">{s.title}</a>
							{#if s.answers}
								<span class={['state', !fine(s) && 'wrong']}>{fine(s) ? `up, ${s.answers.ms} ms` : s.answers.code ? `error ${s.answers.code}` : 'not answering'}</span>
							{/if}
						</h3>
						<p>
							{#if s.deployed}
								Live: {#if s.source}<a href="{s.source}/commit/{s.deployed.commit}" target="_blank" rel="noreferrer">{s.deployed.commit.slice(0, 7)}</a>{:else}{s.deployed.commit.slice(0, 7)}{/if}
								{s.deployed.subject}, deployed {ago(s.deployed.at)} ago
							{:else if s.deploys}Live commit not known until the next deploy{:else}Deployed by hand{/if}
						</p>
						{#if behind(s)}<p class="new">Newer on {s.branch}: {#if s.source}<a href="{s.source}/compare/{s.deployed!.commit}...{s.latest}" target="_blank" rel="noreferrer">see what's changed</a>{:else}{s.latest!.slice(0, 7)}{/if}</p>{/if}
						{#if s.certificate}<p class={{ wrong: daysLeft(s)! < 14 }}>Certificate lasts {daysLeft(s)} more days</p>{/if}
						{#if problem?.id === s.id}<p class="wrong" role="alert">{problem.words}</p>{/if}
					</div>
					<div class="actions">
						<button class="button quiet" onclick={() => read(s)}>Log</button>
						<button class="button quiet" disabled={running || !!asking} onclick={() => start(s, 'restart')}>{asking === `restart ${s.id}` ? 'Restarting...' : 'Restart'}</button>
						{#if s.deploys}
							<button class="button quiet" disabled={running} onclick={() => watch(s)}>Last deploy</button>
							{#if !data.trusted}<a class="button" href="/auth/discord?for=deploy" data-sveltekit-reload>Log in to deploy</a>
							{:else if confirming === s.id}
								<button class="button" onclick={() => start(s, 'deploy')}>Yes, deploy {s.title}</button>
								<button class="button quiet" onclick={() => (confirming = '')}>Cancel</button>
							{:else}<button class="button" disabled={running || !!asking} onclick={() => (confirming = s.id)}>{asking === `deploy ${s.id}` ? 'Starting...' : 'Deploy'}</button>{/if}
						{/if}
					</div>
				</li>
			{/each}
		</ul>

		{#if shown}
			<section class="log" aria-label="{shown.site.title} {shown.kind} log">
				<header>
					<strong><span>///</span> {shown.kind === 'container' ? 'log from' : shown.kind === 'restart' ? (running ? 'restarting' : 'restarted') : running ? 'deploying' : 'last deploy of'} {shown.site.title}</strong>
					<span role="status">
						{#if shown.kind === 'container'}last 200 lines
						{:else if shown.lost}waiting for jay.ax to come back...
						{:else if !shown.ended}running{shown.run ? `, ${ago(shown.run)}` : ''}
						{:else if shown.ended === '0'}finished
						{:else if shown.ended === 'never'}never deployed from here
						{:else if shown.ended === 'cut off'}cut off before it finished
						{:else}failed{/if}
					</span>
					<button onclick={() => { watching++; shown = null; }}>Close</button>
				</header>
				<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
				<pre bind:this={terminal} tabindex="0">{#each shown.lines as line}<span class={look(line)}>{words(line)}{'\n'}</span>{/each}</pre>
			</section>
		{/if}

		<h2>Containers <small>{status.containers.filter((c) => c.up).length} running, {status.containers.filter((c) => !c.up).length} not</small></h2>
		<div class="containers">
			{#each status.containers as c (c.id)}
				<details>
					<summary>
						<span class={['dot', bad(c) ? 'bad' : c.up ? 'good' : '']}></span>
						<strong>{c.name}</strong>
						<span class={['when', bad(c) && 'wrong']}>{doing(c)}</span>
						<span class="cpu">{c.stats ? percent(c.stats.cpu) : ''}</span>
						<span class="memory">{#if c.stats}<meter min="0" max="100" value={c.stats.share} aria-label="Memory">{c.stats.share}%</meter> {c.stats.memory}{/if}</span>
					</summary>
					<table>
						<tbody>
							{#if c.web.length}<tr><th>web</th><td>{#each c.web as url}<a href={url} target="_blank" rel="noreferrer">{url.replace('https://', '')}</a><br />{/each}</td></tr>{/if}
							{#if c.stats}
								<tr><th>memory</th><td>{c.stats.memory} {c.stats.limit ? `of its ${c.stats.limit} limit` : 'with no limit of its own'}, {c.stats.share}%</td></tr>
								<tr><th>cpu</th><td>{c.stats.cpu}% of one core, {c.stats.processes} processes</td></tr>
								<tr><th>network</th><td>{c.stats.network[0]} in, {c.stats.network[1]} out</td></tr>
								<tr><th>disk</th><td>{c.stats.disk[0]} read, {c.stats.disk[1]} written</td></tr>
							{/if}
							{#if !c.up}<tr><th>stopped</th><td>code {c.code}{c.since ? `, ${format.format(c.since)}` : ''}</td></tr>{/if}
							{#if c.starved}<tr><th>problem</th><td class="wrong">ran out of memory</td></tr>{/if}
							{#if c.restarts}<tr><th>restarts</th><td>{c.restarts}</td></tr>{/if}
							{#if c.ports.length}<tr><th>ports</th><td>{#each c.ports as p}{p.ports} <small>{p.protocol} on {p.where}{p.internal ? ' (internal)' : ''}</small><br />{/each}</td></tr>{/if}
							{#if c.networks.length}<tr><th>networks</th><td>{c.networks.join(', ')}</td></tr>{/if}
							{#if c.data.length}<tr><th>data</th><td>{#each c.data as d}{d}<br />{/each}</td></tr>{/if}
							<tr><th>image</th><td>{c.image}</td></tr>
							{#if c.container !== c.name}<tr><th>name</th><td>{c.container}</td></tr>{/if}
						</tbody>
					</table>
				</details>
			{/each}
		</div>

		<div class="pair">
			<section>
				<h2>Using the most memory</h2>
				<table><tbody>{#each status.biggest as p}<tr><td>{p.name}</td><td>{bytes(p.memory)}</td></tr>{/each}</tbody></table>
			</section>
			{#if upkeep?.space?.length}
				<section>
					<h2>Docker's disk use</h2>
					<table><tbody>{#each upkeep.space as s}<tr><td>{s.type}</td><td>{s.size} <small>{s.spare} could be freed</small></td></tr>{/each}</tbody></table>
				</section>
			{/if}
		</div>

		{#if server}<p class="fine">{server.name}, {server.system}, Linux {server.kernel}{upkeep?.docker ? `, Docker ${upkeep.docker}` : ''}. Checked {ago(status.at)} ago.</p>{/if}
	{/if}
</main>

<style>
	main { width: min(90%, 64rem); margin-inline: auto; padding: 9rem 0 6rem; }
	.back { font-size: 0.875rem; text-underline-offset: 0.3em; }
	h1 { font-size: clamp(2.75rem, 8vw, 4.5rem); font-weight: 700; letter-spacing: -0.07em; margin: 1rem 0 2rem; }
	h2 { font-size: 1.1rem; letter-spacing: -0.02em; margin: 3rem 0 1rem; }
	small { font-weight: 400; color: var(--soft); }
	.wrong, .warning { color: var(--accent); }
	.warning { margin-bottom: 1rem; overflow-wrap: anywhere; }

	dl { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 1rem; margin-bottom: 1rem; }
	dl div { padding: 1rem 1.25rem; border-radius: 10px; background: var(--raised); }
	dt { font-size: 0.8125rem; }
	dd { margin: 0; font-size: clamp(1.1rem, 4vw, 1.75rem); font-weight: 600; letter-spacing: -0.05em; line-height: 1.4; color: var(--ink); white-space: nowrap; }
	dl small { display: block; font-size: 0.75rem; line-height: 1.5; }
	.charts { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 1rem; }

	.sites { list-style: none; padding: 0; display: grid; gap: 1rem; }
	.sites li { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 1rem 2rem; padding: 1.25rem; border-radius: 10px; background: var(--raised); font-size: 0.8125rem; }
	.about { flex: 1 1 20rem; min-width: 0; overflow-wrap: anywhere; }
	h3 { font-size: 1rem; line-height: 1.5; }
	h3 a { text-decoration: none; }
	h3 a:hover, .about a:hover { color: var(--accent); }
	.state { font-size: 0.75rem; font-weight: 400; color: var(--soft); margin-left: 0.5rem; }
	.state.wrong { color: var(--accent); }
	.new { color: var(--ink); }
	.actions { display: flex; flex-wrap: wrap; gap: 0.5rem; }
	.button { font-size: 0.8125rem; padding: 0.6rem 1rem; }
	.actions .quiet { background: var(--line); }
	.button:disabled { opacity: 0.5; cursor: default; }

	/* Always dark, like a terminal. */
	.log { margin-top: 1rem; border-radius: 10px; overflow: hidden; background: #141112; color: #b3a7a9; font-size: 0.8125rem; border: 1px solid var(--line); }
	.log header { display: flex; flex-wrap: wrap; align-items: center; gap: 0.25rem 1rem; padding: 0.75rem 1.25rem; border-bottom: 1px solid #3d3235; }
	.log strong { color: #f6f0f0; font-weight: 600; }
	.log strong span { color: #ff6b61; }
	.log header button { margin-left: auto; font: inherit; color: inherit; background: none; border: 0; padding: 0.4rem; text-decoration: underline; cursor: pointer; }
	.log header button:hover { color: #ff6b61; }
	.log pre { height: 26rem; overflow: auto; padding: 1rem 1.25rem; font: inherit; line-height: 1.55; white-space: pre-wrap; overflow-wrap: anywhere; overscroll-behavior: contain; }
	.log .step { color: #f6f0f0; font-weight: 600; }
	.log .detail { opacity: 0.75; }
	.log .good { color: #7fd08a; }
	.log .bad { color: #ff6b61; font-weight: 600; }

	.containers { border-top: 1px solid var(--line); }
	details { border-bottom: 1px solid var(--line); font-size: 0.8125rem; }
	summary { display: grid; grid-template-columns: 0.6rem minmax(8rem, 1fr) 9rem 4rem 13rem; align-items: center; gap: 1rem; padding: 0.7rem 0.2rem; cursor: pointer; font-variant-numeric: tabular-nums; }
	summary:hover { background: var(--raised); }
	summary strong { color: var(--ink); font-weight: 600; overflow-wrap: anywhere; }
	.cpu { text-align: right; }
	.dot { width: 0.6rem; height: 0.6rem; border-radius: 50%; border: 2px solid var(--soft); }
	.dot.good { border-color: light-dark(#1f7a33, #7fd08a); background: light-dark(#1f7a33, #7fd08a); }
	.dot.bad { border-color: var(--accent); background: var(--accent); }
	meter { width: 5rem; height: 0.5rem; vertical-align: middle; margin-right: 0.4rem; appearance: none; border: 0; border-radius: 4px; background: var(--line); overflow: hidden; }
	meter::-webkit-meter-bar { height: 0.5rem; border: 0; border-radius: 4px; background: var(--line); }
	meter::-webkit-meter-optimum-value { background: var(--soft); }
	meter::-moz-meter-bar { background: var(--soft); }
	details table { margin: 0 0 1rem 1.6rem; }
	th, td { padding: 0.2rem 1rem 0.2rem 0; text-align: left; vertical-align: top; font-weight: 400; overflow-wrap: anywhere; }
	th { color: var(--soft); min-width: 6rem; }
	td { color: var(--ink); }

	.pair { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0 2rem; }
	.pair table { width: 100%; font-size: 0.8125rem; border-collapse: collapse; }
	.pair td { border-bottom: 1px solid var(--line); padding: 0.4rem 0; }
	.pair td:last-child { text-align: right; }
	.fine { margin-top: 3rem; font-size: 0.75rem; }
	@media (max-width: 48rem) {
		main { padding: 5.5rem 0 8rem; }
		dl { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.5rem; }
		dl div { padding: 0.75rem; }
		.charts, .pair { grid-template-columns: minmax(0, 1fr); gap: 0.5rem; }
		summary { grid-template-columns: 0.6rem minmax(0, 1fr) auto; gap: 0.2rem 0.75rem; }
		.cpu { grid-column: 2; text-align: left; }
		.memory { grid-column: 3; }
	}
</style>
