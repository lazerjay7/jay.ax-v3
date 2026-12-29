<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { BETA } from '$app/env/public';
	import { home } from './content.ts';

	// Signatures are SVG path text: tiny, sharp at any size, and they follow the theme.
	// Until Discord login is set up this runs as a preview, which keeps one signature in the visitor's
	// own browser. Only the server can say so: a failed request must never look like a preview.
	type Entry = { id: number; name: string; message: string; path: string; waiting: boolean; mine: boolean };
	const KEY = 'guestbook-preview';
	const DRAFT = 'guestbook-draft';
	const FULL = 15000; // the most the server accepts for one drawing
	const MORE = 16; // how many each press of "Show more" adds

	let entries = $state<Entry[]>([]);
	let total = $state(0);
	let next = $state<string | null>(null); // where the server's next page starts
	let first = $state(16); // how many show to begin with: 4 rows, and phones only fit two in a row
	let shown = $state(16);
	let me = $state<{ name: string; owner: boolean } | null>(null);
	let mode = $state<'loading' | 'live' | 'preview' | 'down'>('loading');
	let problem = $state('');
	let said = $state(''); // read out by screen readers
	let expired = $state(false);
	let busy = $state(false);
	let signing = $state(false); // the form is open
	let shut = $state(false); // the beta site's tooltip was closed with Escape, until the pointer or focus leaves
	let head = $state<HTMLElement>()!;
	let acts = $state<HTMLElement>()!;
	let dialog = $state<HTMLDialogElement>()!;
	let pad = $state<SVGSVGElement>()!;
	let name = $state('');
	let message = $state('');
	let strokes = $state<string[]>([]);
	let pointer: number | null = null; // whichever finger, pen or mouse is drawing
	let last = [0, 0];
	let outside = false; // the press began on the backdrop, not inside the form

	const mine = $derived(entries.find((e) => e.mine));
	const visible = $derived(entries.slice(0, shown));
	const rest = $derived(!!next || entries.length > shown); // there are more to show
	const blanks = $derived(Math.max(0, 8 - visible.length) || (4 - (visible.length % 4)) % 4);
	const full = $derived(strokes.reduce((n, s) => n + s.length, 0) > FULL - 40);

	async function get(limit: number, after?: string) {
		const query = new URLSearchParams({ limit: `${limit}`, ...(after && { after }) });
		const res = await fetch(`/api/guestbook?${query}`, { signal: AbortSignal.timeout(15000) });
		if (!res.ok) throw new Error(`${res.status}`);
		return res.json();
	}

	/** Starts again from the newest, keeping as many as are on screen. False when the guestbook couldn't be reached. */
	async function load() {
		let data;
		try {
			data = await get(shown);
		} catch {
			if (mode !== 'live') mode = 'down'; // a blip while live: keep what's on screen
			return false;
		}
		if (data.enabled) {
			({ entries, total, next, me } = data);
			mode = 'live';
			return true;
		}
		mode = 'preview';
		try {
			const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null');
			if (typeof saved?.name === 'string' && /^[ML\d. ]*$/.test(saved.path)) entries = [saved];
		} catch {}
		return true;
	}
	onMount(() => {
		if (matchMedia('(max-width: 48rem)').matches) first = shown = 8;
		// Nothing is fetched until the guestbook is nearly on screen.
		const near = new IntersectionObserver(([e]) => {
			if (!e.isIntersecting) return;
			near.disconnect();
			load();
		}, { rootMargin: '600px' });
		near.observe(head);
		return () => near.disconnect();
	});
	const retry = () => { mode = 'loading'; load(); };

	let list = $state<HTMLUListElement>()!;
	async function more() {
		if (busy) return; // not a disabled button, which would lose keyboard focus
		problem = said = '';
		const want = shown + MORE;
		if (next && entries.length < want) {
			busy = true;
			try {
				const data = await get(want - entries.length, next);
				// One approved since the last page can turn up twice.
				const have = new Set(entries.map((e) => e.id));
				entries.push(...data.entries.filter((e: Entry) => !have.has(e.id)));
				({ total, next } = data);
			} catch {
				problem = "Couldn't load more signatures. Try again.";
				return;
			} finally {
				busy = false;
			}
		}
		shown = want;
		said = `Showing ${visible.length} of ${total} signatures.`;
	}
	async function fewer() {
		shown = first;
		await tick();
		list.scrollIntoView({ block: 'end' }); // or closing it would leave you far down the page
	}

	// Returns true when the server accepted it; otherwise says why.
	async function send(method: string, body: object, done: string) {
		busy = true;
		problem = said = '';
		expired = false;
		try {
			const res = await fetch('/api/guestbook', { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
			if (res.ok) {
				said = done;
				if (!(await load())) problem = `${done} The list couldn't refresh, so reload the page to see it.`;
				return true;
			}
			const why = res.status < 500 && (await res.json().catch(() => null))?.message;
			problem = why || "That didn't save. Try again.";
			if (res.status === 401) {
				expired = true;
				problem = 'Your login has expired.';
			}
			await load(); // the page was out of date: show how things really are
			return false;
		} catch {
			problem = "Can't reach the site. Check your connection and try again.";
			return false;
		} finally {
			busy = false;
		}
	}

	// Kept inside the pad: running off an edge should stop there.
	const at = (e: PointerEvent) => {
		const r = pad.getBoundingClientRect();
		const fit = (v: number, max: number) => Math.min(max, Math.max(0, v * max));
		return [fit((e.clientX - r.left) / r.width, 300), fit((e.clientY - r.top) / r.height, 120)];
	};
	const point = ([x, y]: number[]) => `${x.toFixed(1)} ${y.toFixed(1)}`;
	const start = (e: PointerEvent) => {
		if (e.button || pointer !== null || full) return;
		pointer = e.pointerId;
		pad.setPointerCapture(e.pointerId);
		last = at(e);
		strokes.push(`M${point(last)}L${point(last)}`);
	};
	const draw = (e: PointerEvent) => {
		if (e.pointerId !== pointer || full) return;
		const to = at(e);
		if (Math.hypot(to[0] - last[0], to[1] - last[1]) < 1.5) return; // too small to see
		last = to;
		strokes[strokes.length - 1] += `L${point(to)}`;
	};
	const stop = (e: PointerEvent) => { if (e.pointerId === pointer) pointer = null; };

	const begin = () => {
		problem = '';
		expired = false;
		try {
			// Left over from a login that ran out while signing.
			const draft = JSON.parse(sessionStorage.getItem(DRAFT) ?? 'null');
			if (draft) ({ name, message, strokes } = draft);
			sessionStorage.removeItem(DRAFT);
		} catch {}
		name ||= mine?.name ?? me?.name.slice(0, 40) ?? '';
		message ||= mine?.message ?? '';
		signing = true;
		dialog.showModal();
	};
	const closed = () => { signing = false; pointer = null; };
	const keepDraft = () => {
		try { sessionStorage.setItem(DRAFT, JSON.stringify({ name, message, strokes })); } catch {}
	};

	const sign = async (e: SubmitEvent) => {
		e.preventDefault();
		// A tap leaves a dot, not a signature. Use the name instead. Apologies to anyone called Dot.
		const drawn = strokes.some((s) => s.split('L').length > 2);
		const entry = { name: name.trim(), message: message.trim(), path: drawn ? strokes.join('') : '' };
		if (mode === 'preview') {
			entries = [{ ...entry, id: 0, waiting: false, mine: true }];
			said = 'Signed.';
			try { localStorage.setItem(KEY, JSON.stringify(entries[0])); } catch {}
		} else if (!(await send('POST', entry, me?.owner ? 'Signed.' : 'Signed. It shows to everyone once Jay approves it.'))) return;
		dialog.close();
		name = message = '';
		strokes = [];
		await tick();
		acts.querySelector<HTMLElement>('button:last-of-type')?.focus(); // the button that opened the form may be gone
	};
	const remove = (id: number) => {
		if (!confirm("Delete this signature? This can't be undone.")) return;
		if (mode === 'live') return void send('DELETE', { id }, 'Signature deleted.');
		entries = [];
		try { localStorage.removeItem(KEY); } catch {}
	};
	const logout = async () => {
		const left = await fetch('/auth/logout', { method: 'POST' }).then((r) => r.ok, () => false);
		problem = left && (await load()) ? '' : "Couldn't log you out. Try again.";
	};
</script>

<svelte:window onkeydown={(e) => { if (BETA && e.key === 'Escape') shut = true; }} />

<div class="head" bind:this={head}>
	<div><h2>guestbook</h2><p>Sign my site. <a href="/privacy">What I store</a></p></div>
	<div class="acts" bind:this={acts}>
		{#if me}<button class="button quiet" onclick={logout}>Log out</button>{/if}
		{#if mine}<button class="button quiet" disabled={busy} onclick={() => remove(mine.id)}>Remove mine</button>{/if}
		{#if BETA}
			<!-- Not really disabled, or a keyboard could never reach the tooltip. -->
			<span class={['off', { shut }]} role="group" onpointerenter={() => (shut = false)} onpointerleave={() => (shut = false)} onfocusout={() => (shut = false)}>
				<button class="button" aria-disabled="true" aria-describedby="gb-beta" onclick={() => (shut = false)}>Sign the guestbook</button>
				<span class="tip" id="gb-beta">This is the beta site. Go and sign it on <a href="{home}/#guestbook">the main one</a></span>
			</span>
		{:else if mine}<button class="button" disabled={busy} onclick={begin}>Sign again</button>
		{:else if mode === 'live' && !me}<a class="button" href="/auth/discord" data-sveltekit-reload>Log in with Discord to sign</a>
		{:else}<button class="button" disabled={mode === 'loading' || mode === 'down'} onclick={begin}>Sign the guestbook</button>{/if}
	</div>
</div>

<p class="unseen" role="status">{said}</p>
{#if mode === 'down'}<p class="problem" role="alert">The guestbook isn't answering right now. <button class="link" onclick={retry}>Try again</button></p>{/if}
{#if problem && !signing}<p class="problem" role="alert">{problem}</p>{/if}
<ul id="signatures" bind:this={list}>
	{#each visible as e, i (e.id)}
		<li class={['signed', i >= first && 'extra']}>
			{#if e.path}<svg viewBox="0 0 300 120" role="img" aria-label="{e.name}'s signature" style:rotate="{(e.id % 7) - 3}deg"><path d={e.path} /></svg>
			{:else}<span class="typed">{e.name}</span>{/if}
			<p><strong>{e.name}</strong>{e.message}</p>
			{#if e.waiting && me?.owner}
				<div class="review">
					<button disabled={busy} onclick={() => send('PATCH', { id: e.id }, 'Signature approved.')}>Approve</button>
					<button disabled={busy} onclick={() => remove(e.id)}>Delete</button>
				</div>
			{:else if e.waiting}<small>Waiting for Jay to approve it</small>
			{:else if me?.owner && !e.mine}<div class="review"><button disabled={busy} onclick={() => remove(e.id)}>Delete</button></div>{/if}
		</li>
	{/each}
	{#each { length: blanks }}<li class="line" aria-hidden="true">×</li>{/each}
</ul>
{#if next || entries.length > first}
	<button class="button quiet more" aria-disabled={busy} aria-controls="signatures" onclick={rest ? more : fewer}>
		{rest ? `Show more (${visible.length} of ${total})` : 'Show fewer'}
	</button>
{/if}
{#if mode === 'preview'}<p class="note">Preview: a signature only shows in your own browser until the guestbook is connected.</p>{/if}

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
<dialog bind:this={dialog} aria-label="Sign the guestbook" onclose={closed}
	onpointerdown={(e) => (outside = e.target === dialog)}
	onclick={(e) => outside && e.target === dialog && dialog.close()}
>
	<form onsubmit={sign}>
		<h3>Sign the guestbook</h3>
		{#if mine && !me?.owner && mode === 'live'}<p class="note">This replaces the signature you have now, and Jay has to approve it again.</p>{/if}
		<label for="gb-name">Your name</label>
		<input id="gb-name" bind:value={name} required maxlength="40" pattern=".*\S.*" autocomplete="nickname" />
		<label for="gb-message">Message (optional)</label>
		<input id="gb-message" bind:value={message} maxlength="120" autocomplete="off" />
		<div class="row"><span id="gb-pad">Draw your signature, or leave it blank to use your name</span>
			<button type="button" class="clear" onclick={() => (strokes = [])} disabled={!strokes.length}>Clear</button></div>
		<svg class="pad" bind:this={pad} viewBox="0 0 300 120" role="img" aria-labelledby="gb-pad"
			onpointerdown={start} onpointermove={draw} onpointerup={stop} onpointercancel={stop}
			onselectstart={(e) => e.preventDefault()}>
			<line x1="20" y1="95" x2="280" y2="95" /><path d={strokes.join('')} />
		</svg>
		{#if full}<p class="note" role="status">That's the limit.</p>{/if}
		{#if problem && signing}<p class="problem" role="alert">{problem}
			{#if expired}<a href="/auth/discord" data-sveltekit-reload onclick={keepDraft}>Log in again</a>. Your signature will be kept.{/if}</p>{/if}
		<div class="row end">
			<button type="button" class="button quiet" onclick={() => dialog.close()}>Cancel</button>
			<button class="button" disabled={busy}>Sign</button>
		</div>
	</form>
</dialog>

<style>
	.head { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 1.25rem; margin-bottom: 1.5rem; }
	h2 { margin-bottom: 0.75rem; }
	ul { list-style: none; padding: 0; display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 1.5rem 2rem; margin-bottom: 2rem; }
	li { min-height: 7.5rem; }
	.extra { animation: appear 0.4s var(--ease) both; }
	@keyframes appear { from { opacity: 0; translate: 0 1rem; } }
	.more { display: block; margin: 0 auto 2rem; }
	.line { display: flex; align-items: end; border-bottom: 1.5px solid var(--line); color: var(--line); font-size: 1.25rem; }
	.signed { display: flex; flex-direction: column; justify-content: end; font-size: 0.875rem; line-height: 1.45; }
	.signed svg { width: 100%; transition: rotate 0.2s var(--ease); }
	.signed:hover svg { rotate: 0deg !important; }
	.signed p { overflow-wrap: anywhere; }
	strong { display: block; color: var(--ink); }
	.typed { font: 600 2rem/1.2 var(--display); letter-spacing: -0.05em; color: var(--accent); rotate: -3deg; margin-bottom: 0.75rem; overflow-wrap: anywhere; }
	path { fill: none; stroke: var(--accent); stroke-width: 3; stroke-linecap: round; stroke-linejoin: round; }
	.acts, .review { display: flex; flex-wrap: wrap; gap: 0.6rem; }
	.button:disabled { opacity: 0.55; cursor: progress; }
	.off { position: relative; }
	.off .button, .off .button:hover { opacity: 0.55; cursor: not-allowed; background: var(--brand); scale: none; }
	.tip {
		position: absolute; z-index: 5; bottom: calc(100% + 0.4rem); left: 50%; translate: -50% 0.3rem;
		width: max-content; max-width: 13rem; padding: 0.4rem 0.7rem; border-radius: 8px;
		background: var(--brand); color: #fff; font-size: 0.85rem; line-height: 1.35;
		visibility: hidden; opacity: 0; transition: opacity 0.15s, translate 0.15s, visibility 0.15s;
	}
	.tip a { color: inherit; }
	/* Bridges the gap, so the pointer can move onto the tip without it closing. */
	.tip::after { content: ''; position: absolute; inset: 100% 0 auto; height: 0.5rem; }
	.off:hover .tip, .off:focus-within .tip { visibility: visible; opacity: 1; translate: -50% 0; }
	.off.shut .tip { visibility: hidden; opacity: 0; }
	.review button, .link { font: inherit; color: var(--accent); background: none; border: 0; padding: 0.4rem 0; text-decoration: underline; cursor: pointer; }
	small { font-size: 0.8125rem; color: var(--accent); }
	.problem { color: var(--accent); margin-block: 0.75rem; }
	.note { font-size: 0.875rem; }
	form .note { margin-bottom: 1rem; }

	form { width: min(92vw, 32rem); padding: 1.5rem; border-radius: 20px; background: var(--bg); border: 1px solid var(--line); }
	h3 { font-size: 1.4rem; letter-spacing: -0.05em; margin-bottom: 1.25rem; }
	label, .row span { font-size: 0.875rem; }
	input { width: 100%; font: inherit; color: var(--ink); background: var(--raised); border: 1px solid var(--field); border-radius: 10px; padding: 0.7rem 0.9rem; margin: 0.25rem 0 1rem; }
	.row { display: flex; justify-content: space-between; align-items: center; gap: 1rem; }
	.end { justify-content: end; margin-top: 1.25rem; gap: 0.6rem; }
	.clear { font: inherit; font-size: 0.875rem; color: var(--accent); background: none; border: 0; padding: 0.6rem 0; cursor: pointer; }
	.clear:disabled { opacity: 0.45; cursor: default; }
	.pad { display: block; width: 100%; background: var(--raised); border: 1px solid var(--field); border-radius: 10px; touch-action: none; cursor: crosshair; }
	/* Safari selects nearby text while you draw unless told not to */
	.pad, .row { -webkit-user-select: none; user-select: none; }
	.pad line { stroke: var(--line); stroke-width: 1.5; }
	@media (max-width: 48rem) { ul { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1rem 1.25rem; } li { min-height: 5.5rem; } }
	@media (prefers-reduced-motion: reduce) { .extra { animation: none; } }
</style>
