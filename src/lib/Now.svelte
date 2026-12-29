<script lang="ts">
	import { onMount } from 'svelte';
	import { discord, hasMusic, timezone } from './content.ts';
	import { Listening } from './listening.svelte.ts';
	import type { Presence } from './presence.ts';
	import Slashes from './Slashes.svelte';

	let { time }: { time: number } = $props();

	let now = $state<Presence | null>(null);
	const listening = new Listening();
	const song = $derived(listening.playing);

	const clock = $derived(
		new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit', timeZone: timezone }).format(time)
	);
	const words = { online: 'online', idle: 'away', dnd: 'busy', offline: 'offline' };

	const a = $derived(now?.activity);

	// 75 seconds is 1:15, and an hour or more is 1:01:15.
	const elapsed = $derived.by(() => {
		const secs = Math.floor((time - (a?.since ?? 0)) / 1000);
		if (!time || !a?.since || secs < 0) return '';
		const parts = [Math.floor(secs / 3600), Math.floor(secs / 60) % 60, secs % 60];
		return (parts[0] ? parts : parts.slice(1)).map((n, i) => (i ? String(n).padStart(2, '0') : n)).join(':');
	});

	// Comes from the site's own bot. If it isn't running, only the handle shows.
	let misses = 0;
	let latest = 0;
	async function refresh() {
		if (document.hidden) return;
		const mine = ++latest;
		try {
			const res = await fetch('/api/presence', { signal: AbortSignal.timeout(10000) });
			if (!res.ok) throw new Error(`${res.status}`);
			const answer = await res.json();
			if (mine !== latest) return; // a newer request has overtaken this one
			now = answer;
			misses = 0;
		} catch {
			if (++misses >= 3) now = null; // one bad moment, such as a phone waking up, shouldn't blank it
		}
	}

	onMount(() => (hasMusic ? listening.start() : undefined));
	onMount(() => {
		refresh();
		const t = setInterval(refresh, 15000);
		document.addEventListener('visibilitychange', refresh);
		return () => { clearInterval(t); document.removeEventListener('visibilitychange', refresh); };
	});
</script>

<dl>
	<div>
		<dt>On Discord</dt>
		<dd>{discord.handle}</dd>
		{#if now}
			<dd class="status {now.status}">{words[now.status]}{#if now.note}<span>, {now.note}</span>{/if}</dd>
			{#if a}
				<dd class="activity">
					{#if a.image}<img src={a.image} alt="" width="56" height="56" referrerpolicy="no-referrer" />{/if}
					<div>
						<p>{a.verb} <strong>{a.name}</strong></p>
						{#each a.lines as line}<p>{line}</p>{/each}
						{#if elapsed}<p class="clock">{elapsed}</p>{/if}
					</div>
				</dd>
			{/if}
		{/if}
	</div>
	{#if song}
		<div>
			<dt>Listening to {#key song.name}<Slashes />{/key}</dt>
			<dd class="activity">
				{#if song.cover}<img src={song.thumb ?? song.cover} alt="" width="56" height="56" />{/if}
				<div>
					<p><a href={song.url ?? '/music'}><strong>{song.name}</strong></a></p>
					<p>{song.artist}</p>
					{#if song.album}<p>{song.album}</p>{/if}
				</div>
			</dd>
		</div>
	{:else if hasMusic}
		<!-- Always here, so the page doesn't jump when the answer arrives. -->
		<div><dt>Music</dt><dd>{listening.status === 'done' ? 'Not playing' : '--'}</dd></div>
	{/if}
	<div><dt>My time</dt><dd class="clock">{time ? clock : '--:--:--'}</dd></div>
	<div><dt>Building</dt><dd>this website</dd></div>
</dl>

<style>
	dl { display: grid; gap: 1.1rem; }
	dt { font-size: 0.875rem; }
	dd { margin: 0; font-size: 1.25rem; font-weight: 600; letter-spacing: -0.04em; line-height: 1.4; color: var(--ink); overflow-wrap: anywhere; }
	.status, .activity { font-size: 0.9375rem; font-weight: 400; letter-spacing: -0.02em; }
	.status::before { content: ''; display: inline-block; width: 0.6rem; height: 0.6rem; margin-right: 0.5rem; border-radius: 50%; background: var(--dot); }
	.online { --dot: #23a55a; }
	.idle { --dot: #f0b232; }
	.dnd { --dot: #f23f43; }
	.offline { --dot: #80848e; }
	.activity { display: flex; gap: 0.8rem; align-items: center; margin-top: 0.6rem; }
	.activity img { flex: none; border-radius: 8px; object-fit: cover; background: var(--raised); }
	.activity div { min-width: 0; }
	.activity p { margin: 0; line-height: 1.5; font-size: 0.875rem; }
	.activity strong { color: var(--ink); }
	.activity a { text-decoration: none; }
	.activity a:hover strong { color: var(--accent); }
	.clock { font-variant-numeric: tabular-nums; }
</style>
