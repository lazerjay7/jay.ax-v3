<script lang="ts">
	import { onMount } from 'svelte';
	import Animated from './Animated.svelte';
	import Cover from './Cover.svelte';
	import { ago, Listening } from './listening.svelte.ts';
	import type { Album, Artist, Genre, Range, Song, Source, Top } from './music.ts';
	import Slashes from './Slashes.svelte';

	const periods: { id: Range; label: string }[] = [
		{ id: 'this_week', label: 'week' },
		{ id: 'this_month', label: 'month' },
		{ id: 'this_year', label: 'year' }
	];

	const sources: Record<Source, string> = {
		synced: 'Up to date with ListenBrainz',
		behind: 'ListenBrainz is behind, using local list',
		down: "ListenBrainz isn't answering, showing saved songs"
	};

	let period = $state<Range>('this_month');
	let albums = $state<Album[]>([]);
	let songs = $state<Song[]>([]);
	let artists = $state<Artist[]>([]);
	let genres = $state<Genre[]>([]);
	let status = $state<'loading' | 'done' | 'failed'>('loading'); // the top lists
	let pointed = $state(-1); // the top album being pointed at, whose cover moves if it can
	const listening = new Listening(); // recently played, which can fail on its own
	let again: ReturnType<typeof setTimeout>;
	let asking: AbortController | undefined;
	let gone = false;

	const most = $derived(Math.max(1, ...artists.map((a) => a.plays)));
	const mostGenre = $derived(Math.max(1, ...genres.map((g) => g.plays)));
	const song = $derived(listening.playing);
	const said = $derived(status === 'done' ? `Showing this ${periods.find((p) => p.id === period)?.label}` : '');

	const plays = (n: number) => `${n} ${n === 1 ? 'play' : 'plays'}`;
	const about = (x: { genres: string[]; year: number }) => [x.genres[0], x.year || ''].filter(Boolean).join(', ');
	const length = (secs: number) => `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;

	// Each period is kept once it's loaded, so going back to one shows it straight away.
	const lists = new Map<Range, { data: Top; at: number }>();
	const FRESH = 5 * 60_000;

	async function get(id: Range, signal?: AbortSignal) {
		const limit = AbortSignal.timeout(30000);
		const res = await fetch(`/api/music?top=${id}`, { signal: signal ? AbortSignal.any([signal, limit]) : limit });
		if (!res.ok) throw new Error(`${res.status}`);
		const data: Top = await res.json();
		lists.set(id, { data, at: Date.now() });
		return data;
	}
	const show = (data: Top) => { ({ albums, songs, artists, genres } = data); status = 'done'; };

	/** Loads the periods that aren't showing, ready for when they're picked. */
	async function others() {
		for (const { id } of periods) if (!gone && !lists.has(id)) await get(id).catch(() => null);
	}
	/** Reaching for the buttons is a good sign that the other covers are wanted next. */
	const reach = () => {
		for (const { data } of lists.values()) for (const a of data.albums) if (a.cover) new Image().src = a.thumb ?? a.cover;
	};

	// Covers the site hasn't stored yet arrive a little later, so ask again a few times.
	async function top(id: Range, tries = 12) {
		clearTimeout(again);
		asking?.abort();
		const { signal } = (asking = new AbortController());
		const had = lists.get(id);
		if (had) show(had.data);
		else if (period !== id) status = 'loading';
		period = id;
		if (had && !had.data.waiting && Date.now() - had.at < FRESH) return;
		let wait = 0;
		try {
			const data = await get(id, signal);
			show(data);
			if (data.waiting) wait = 3000;
		} catch {
			if (signal.aborted) return; // a newer choice is loading, or the page was left
			if (status !== 'done') status = 'failed';
			wait = 5000;
		}
		if (wait && tries && !gone) again = setTimeout(() => top(id, tries - 1), wait);
	}
	onMount(() => {
		void top(period).then(others);
		const stop = listening.start();
		return () => { gone = true; asking?.abort(); clearTimeout(again); stop(); };
	});
</script>

{#if song}
	<div class="latest">
		<span class="art">{#if song.cover}{#key song.cover}<Cover src={song.cover} thumb={song.thumb} />{/key}{/if}{#if song.animated}{#key song.animated}<Animated src={song.animated} />{/key}{/if}</span>
		<div>
			<p>Playing now {#key song.name}<Slashes />{/key}</p>
			<h2><a href={song.url}>{song.name}</a></h2>
			<p class="by">{song.artist}</p>
			<dl>
				{#if song.album}<div><dt>Album</dt><dd>{song.album}</dd></div>{/if}
				{#if song.length}<div><dt>Length</dt><dd>{length(song.length)}</dd></div>{/if}
				{#if song.genres.length}<div><dt>{song.genres.length === 1 ? 'Genre' : 'Genres'}</dt><dd>{song.genres.join(', ')}</dd></div>{/if}
				{#if song.year}<div><dt>Released</dt><dd>{song.year}</dd></div>{/if}
			</dl>
			{#if song.url?.startsWith('https://music.apple.com/')}<a href={song.url}>Listen on Apple Music</a>{/if}
		</div>
	</div>
{/if}

<div class="head">
	<h2>Recently played</h2>
	{#if listening.status === 'done'}<p class="source {listening.source}">{sources[listening.source]}</p>{/if}
</div>
<ul class="recent">
	{#each listening.past as t}
		<li>
			<span class="thumb">{#if t.cover}<img src={t.cover} alt="" loading="lazy" />{/if}</span>
			<a href={t.url}><strong>{t.name}</strong>{t.artist}{#if t.album}<br />{t.album}{/if}{#if about(t)}<br /><small>{about(t)}</small>{/if}</a>
			<span class="side">{ago(t, listening.clock)}{#if t.length}<br />{length(t.length)}{/if}</span>
		</li>
	{:else}
		{#if listening.status === 'loading'}{#each { length: 6 }}<li aria-hidden="true"><span class="thumb"></span><b class="bar"></b></li>{/each}
		{:else if listening.status === 'failed'}<li>Couldn't load recent songs.</li>
		{:else}<li>Nothing played yet.</li>{/if}
	{/each}
</ul>

<div class="head">
	<h2>Most played</h2>
	<div class="periods" role="group" aria-label="Time period" onpointerenter={reach} onfocusin={reach}>
		{#each periods as p}<button aria-pressed={period === p.id} onclick={() => top(p.id)}>{p.label}</button>{/each}
	</div>
</div>

<p class="unseen" role="status">{said}</p>
{#if status === 'failed'}
	<p class="failed" role="alert">Top albums, songs and artists aren't available right now. <button class="again" onclick={() => { status = 'loading'; top(period); }}>Try again</button></p>
{:else}
	<div class="albums">
		{#if status === 'done'}
			{#each albums as a, i}
				<a href={a.url} onpointerenter={() => (pointed = i)} onpointerleave={() => (pointed = -1)} onfocus={() => (pointed = i)} onblur={() => (pointed = -1)}>
					<span class="art">{#if a.cover}{#key a.cover}<Cover src={a.cover} thumb={a.thumb} />{/key}{/if}{#if a.animated && pointed === i}<Animated src={a.animated} />{/if}</span>
					<strong>{a.name}</strong><span>{a.artist}</span>{#if about(a)}<span>{about(a)}</span>{/if}<span>{plays(a.plays)}</span>
				</a>
			{:else}<p class="none">No top albums{artists.length || songs.length ? '' : ', songs or artists'} for this period yet. ListenBrainz updates these daily.</p>{/each}
		{:else}
			{#each { length: 5 }}<div aria-hidden="true"><span class="art shimmer"></span></div>{/each}
		{/if}
	</div>
{/if}
<div class="split">
	{#if status === 'loading' || (status === 'done' && artists.length)}<div>
		<h2>Top artists</h2>
		<ol>
			{#if status === 'done'}
				{#each artists as a}
					<li><a href={a.url}>{a.name}</a><span>{plays(a.plays)}</span><i style:width="{(a.plays / most) * 100}%"></i></li>
				{/each}
			{:else}
				{#each { length: 5 }, i}<li aria-hidden="true"><b class="bar"></b><i class="blank" style:width="{100 - i * 16}%"></i></li>{/each}
			{/if}
		</ol>
	</div>{/if}
	{#if status === 'loading' || (status === 'done' && songs.length)}<div>
		<h2>Top songs</h2>
		<ul>
			{#if status === 'done'}
				{#each songs as t}
					<li>
						<span class="thumb">{#if t.cover}<img src={t.cover} alt="" loading="lazy" />{/if}</span>
						<a href={t.url}><strong>{t.name}</strong>{t.artist}{#if about(t)}<br /><small>{about(t)}</small>{/if}</a>
						<span>{plays(t.plays)}</span>
					</li>
				{/each}
			{:else}
				{#each { length: 5 }}<li aria-hidden="true"><span class="thumb"></span><b class="bar"></b></li>{/each}
			{/if}
		</ul>
	</div>{/if}
	{#if status === 'done' && genres.length}<div class="genres">
		<h2>Top genres</h2>
		<ol>
			{#each genres as g}
				<li>{g.name}<span>{plays(g.plays)}</span><i style:width="{(g.plays / mostGenre) * 100}%"></i></li>
			{/each}
		</ol>
	</div>{/if}
</div>

<style>
	.latest { display: grid; grid-template-columns: 15rem minmax(0, 1fr); gap: 2.5rem; align-items: center; margin-bottom: 4rem; }
	.latest .art { margin: 0; }
	.latest h2 { font-size: clamp(1.6rem, 4vw, 2.4rem); line-height: 1.2; letter-spacing: -0.05em; margin-block: 0.4rem 0.3rem; overflow-wrap: anywhere; }
	.latest h2 a { color: inherit; text-decoration: none; }
	.latest h2 a:hover { color: var(--accent); }
	.by { font-size: 1.125rem; }
	dl { display: flex; flex-wrap: wrap; gap: 0.75rem 2.5rem; margin-block: 1.25rem; }
	dt { font-size: 0.875rem; }
	dd { margin: 0; color: var(--ink); overflow-wrap: anywhere; }
	.recent { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1.4rem 4rem; margin-bottom: 4rem; }
	.side { text-align: right; font-variant-numeric: tabular-nums; }

	.head h2 { margin: 0; }
	.head { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 1rem; margin-bottom: 1.75rem; }
	.source { font-size: 0.8125rem; }
	.source::before { content: ''; display: inline-block; width: 0.55rem; height: 0.55rem; margin-right: 0.5rem; border-radius: 50%; background: var(--dot); }
	.synced { --dot: #23a55a; }
	.behind { --dot: #f0b232; }
	.down { --dot: #f23f43; }
	.periods { display: flex; gap: 0.25rem; padding: 0.25rem; border-radius: 14px; background: var(--raised); }
	.periods button { font: inherit; color: inherit; background: none; border: 0; border-radius: 10px; padding: 0.55rem 0.9rem; cursor: pointer; }
	.periods button[aria-pressed='true'] { background: var(--brand); color: #fff; text-decoration: underline; text-underline-offset: 0.3em; }
	.again { font: inherit; color: var(--accent); background: none; border: 0; text-decoration: underline; cursor: pointer; }

	.albums { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 1rem; margin-bottom: 3rem; font-size: 0.875rem; line-height: 1.5; }
	.albums a { text-decoration: none; }
	.albums a > strong, .albums a > span:not(.art) { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.albums .none { grid-column: 1 / -1; font-size: 1rem; }
	strong { color: var(--ink); font-weight: 600; }
	.art { position: relative; display: grid; place-items: center; aspect-ratio: 1; border-radius: 8px; overflow: hidden; background: var(--raised); margin-bottom: 0.6rem; }
	img { display: block; width: 100%; height: 100%; object-fit: cover; }
	.shimmer { background: linear-gradient(100deg, var(--raised) 35%, var(--line) 50%, var(--raised) 65%) 0 0 / 300% 100%; animation: sweep 1.8s linear infinite; }
	@keyframes sweep { from { background-position: 100% 0; } to { background-position: 0 0; } }

	.split { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 4rem; }
	.genres { grid-column: 1 / -1; }
	.genres ol { grid-template-columns: repeat(2, minmax(0, 1fr)); column-gap: 4rem; }
	.genres li { color: var(--ink); }
	.genres span { color: var(--soft); }
	small { font-size: 0.8125rem; }
	h2 { font-size: 1.1rem; letter-spacing: -0.02em; margin-bottom: 1.1rem; }
	.bar { display: block; width: 60%; height: 1rem; margin-block: 0.3rem; border-radius: 4px; background: var(--raised); }
	.failed { margin-bottom: 3rem; }
	ol, ul { list-style: none; padding: 0; display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.9rem; font-size: 0.9375rem; }
	ol li { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 0.3rem 1rem; }
	ol a { color: var(--ink); text-decoration: none; }
	i { grid-column: 1 / -1; height: 6px; border-radius: 3px; background: var(--brand); transition: width 0.6s var(--ease); }
	i.blank { background: var(--line); }
	ul li { display: flex; align-items: center; gap: 0.9rem; line-height: 1.4; }
	ul a { flex: 1; min-width: 0; text-decoration: none; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	ul strong { display: block; overflow: hidden; text-overflow: ellipsis; }
	a:hover, a:hover strong { color: var(--accent); }
	.thumb { flex: none; width: 2.75rem; height: 2.75rem; border-radius: 6px; overflow: hidden; background: var(--raised); }
	@media (max-width: 48rem) {
		.albums { grid-template-columns: repeat(2, minmax(0, 1fr)); }
		.albums > :first-child { grid-column: span 2; }
		.split, .recent, .genres ol { grid-template-columns: minmax(0, 1fr); }
		.split { gap: 2.5rem; }
		.genres { grid-column: auto; }
		.latest { grid-template-columns: minmax(0, 1fr); gap: 1.5rem; }
		.latest .art { width: min(100%, 15rem); }
	}
</style>
