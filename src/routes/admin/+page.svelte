<script lang="ts">
	import { timezone } from '#lib/content.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const format = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: timezone });
	const when = (ms: number) => format.format(ms);
	const kb = (bytes: number) => `${Math.round(bytes / 1024).toLocaleString('en-GB')} KB`;
</script>

<svelte:head>
	<title>admin | jay.ax</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<main id="main" class="arrive" tabindex="-1">
	<h1>admin</h1>
	<dl>
		<div><dt>containers, sites, deploys</dt><dd><a href="/admin/server">server</a></dd></div>
		<div><dt>songs in full history</dt><dd>{data.listens.toLocaleString('en-GB')}</dd></div>
		<div><dt>guestbook.db</dt><dd>{kb(data.files.guestbook)}</dd></div>
		<div><dt>music.db</dt><dd>{kb(data.files.music)}</dd></div>
		<div><dt>covers</dt><dd><a href="/admin/covers" aria-label="See all {data.files.covers} covers">{data.files.covers}</a></dd></div>
		<div><dt>animated covers</dt><dd><a href="/admin/covers?kind=animated" aria-label="See all {data.files.animated} animated covers">{data.files.animated}</a></dd></div>
	</dl>

	<h2 id="signatures">Signatures <small>{data.signatures.length}</small></h2>
	<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
	<div class="table" role="region" aria-labelledby="signatures" tabindex="0">
		<table>
			<thead><tr><th>ID</th><th>Name</th><th>Message</th><th>Drawing</th><th>Discord ID</th><th>Approved</th><th>Signed</th></tr></thead>
			<tbody>
				{#each data.signatures as s (s.id)}
					<tr>
						<td>{s.id}</td><td>{s.name}</td><td class="long">{s.message}</td>
						<td>{#if s.path}<svg viewBox="0 0 300 120" role="img" aria-label="Signature by {s.name}"><path d={s.path} /></svg>{/if}</td>
						<td>{s.discord_id}</td><td>{s.approved ? 'yes' : 'no'}</td><td>{when(Date.parse(`${s.created.replace(' ', 'T')}Z`))}</td>
					</tr>
				{:else}<tr><td colspan="7">No signatures yet.</td></tr>{/each}
			</tbody>
		</table>
	</div>

	<h2 id="plays">Songs recorded here <small>{data.plays.length}, keeps the last 200</small></h2>
	<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
	<div class="table" role="region" aria-labelledby="plays" tabindex="0">
		<table>
			<thead><tr><th>Started</th><th>Song</th><th>Artist</th><th>Album</th></tr></thead>
			<tbody>
				{#each data.plays as p}<tr><td>{when(p.at * 1000)}</td><td class="long">{p.name}</td><td class="long">{p.artist}</td><td class="long">{p.album}</td></tr>
				{:else}<tr><td colspan="4">Nothing recorded yet.</td></tr>{/each}
			</tbody>
		</table>
	</div>

	<h2 id="lookups">Music lookups <small>{data.lookups.length < data.total ? `newest ${data.lookups.length} of ${data.total}` : data.total}</small></h2>
	<form>
		<input type="search" name="q" value={data.text} aria-label="Search music lookups" placeholder="Song, artist or kind" maxlength="100" />
		<button class="button quiet">Search</button>
	</form>
	{#each data.lookups as l (l.key)}
		<details>
			<summary><strong>{l.kind}</strong> <span class="name">{l.name}</span> <time>{when(l.at)}</time></summary>
			<pre>{l.value}</pre>
		</details>
	{:else}<p>Nothing matches.</p>{/each}
</main>

<style>
	main { width: min(90%, 64rem); margin-inline: auto; padding: 9rem 0 6rem; }
	h1 { font-size: clamp(2.75rem, 8vw, 4.5rem); font-weight: 700; letter-spacing: -0.07em; margin-bottom: 2rem; }
	dl { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 1rem; }
	dl div { position: relative; padding: 1rem 1.25rem; border-radius: 10px; background: var(--raised); }
	dt { font-size: 0.8125rem; }
	dd { margin: 0; font-size: clamp(1.1rem, 4vw, 1.75rem); font-weight: 600; letter-spacing: -0.05em; line-height: 1.4; color: var(--ink); white-space: nowrap; }
	/* The link covers its whole tile. */
	dd a { text-decoration: none; }
	dd a::before { content: ''; position: absolute; inset: 0; border-radius: 10px; }
	dd a::after { content: ' →'; color: var(--accent); }
	dd a:focus-visible { outline: none; }
	dd a:focus-visible::before { outline: 3px solid var(--accent); outline-offset: 4px; }
	dl div:has(a):hover { background: var(--line); }
	h2 { font-size: 1.1rem; letter-spacing: -0.02em; margin: 3rem 0 1rem; }
	small { font-weight: 400; color: var(--soft); }
	.table { max-height: 30rem; overflow: auto; border: 1px solid var(--line); border-radius: 10px; }
	table { width: 100%; border-collapse: collapse; font-size: 0.8125rem; }
	th, td { padding: 0.6rem 0.9rem; text-align: left; white-space: nowrap; border-bottom: 1px solid var(--line); }
	th { position: sticky; top: 0; background: var(--raised); color: var(--ink); }
	tbody tr:last-child td { border-bottom: 0; }
	.long { white-space: normal; min-width: 11rem; overflow-wrap: anywhere; }
	svg { display: block; width: 6rem; height: auto; fill: none; stroke: var(--ink); stroke-width: 3; stroke-linecap: round; stroke-linejoin: round; }
	form { display: flex; flex-wrap: wrap; gap: 0.75rem; margin-bottom: 1rem; }
	input { flex: 1; min-width: 12rem; font: inherit; color: var(--ink); background: none; border: 1px solid var(--field); border-radius: 14px; padding: 0.6rem 1rem; }
	details { border-bottom: 1px solid var(--line); font-size: 0.8125rem; }
	summary { display: flex; flex-wrap: wrap; gap: 0.2rem 1rem; padding: 0.7rem 0.2rem; cursor: pointer; }
	summary:hover { color: var(--ink); }
	.name { flex: 1; min-width: 12rem; overflow-wrap: anywhere; }
	strong { color: var(--ink); font-weight: 600; }
	pre { max-height: 24rem; overflow: auto; padding: 1rem; margin-bottom: 1rem; border-radius: 10px; background: var(--raised); color: var(--ink); font: inherit; }
	@media (max-width: 48rem) {
		main { padding: 5.5rem 0 8rem; }
		dl { gap: 0.5rem; }
		dl div { padding: 0.75rem; }
		dt { font-size: 0.75rem; }
	}
</style>
