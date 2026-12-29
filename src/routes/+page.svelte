<script lang="ts">
	import { onMount } from 'svelte';
	import Fill from '#lib/Fill.svelte';
	import Guestbook from '#lib/Guestbook.svelte';
	import Now from '#lib/Now.svelte';
	import Portrait from '#lib/Portrait.svelte';
	import Server from '#lib/Server.svelte';
	import Teaser from '#lib/Teaser.svelte';
	import { bio, cars, email, hasMusic, links, name, tagline, teasers } from '#lib/content.ts';
	import { photos } from '#lib/photos.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const cover = photos.find((p) => p.folder === cars[0].folder);

	let time = $state(0); // 0 until the browser takes over from the prebuilt page
	let exact = $state<{ age: number; at: number } | null>(null); // from the server, then counted up from there
	const age = $derived(exact ? exact.age + Math.max(0, time - exact.at) / 31_556_952_000 : data.age);
	const live = (t: string) => t.replace('AGE', `${Math.floor(age)}`).replace('EXACT', exact ? age.toFixed(9) : `${age}`);

	// Easter egg: click the slashes and they launch in BMW M's colours, then settle back.
	// Adds at least 5 horsepower, like all M stripes.
	const M = ['#81c4ff', '#16588e', '#e7222e'];
	let running: Animation[] = [];
	function launch(e: MouseEvent) {
		const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
		const at = (x: number) => (still ? {} : { translate: `${x}em 0` });
		for (const a of running) a.cancel();
		running = [...(e.currentTarget as HTMLElement).children].map((slash, i) => {
			const lit = { color: M[i], '--edge': M[i] };
			return slash.animate(
				[
					{ offset: 0, ...at(0) },
					{ offset: 0.14, ...at(-0.22), easing: 'cubic-bezier(0.2, 0.9, 0.3, 1)' },
					{ offset: 0.28, ...at(0.1), ...lit },
					{ offset: 0.38, ...at(0), ...lit },
					{ offset: 0.82, ...at(0), ...lit },
					{ offset: 1, ...at(0) }
				],
				{ duration: 2600, delay: i * 110 }
			);
		});
	}

	onMount(() => {
		time = Date.now();
		fetch('/api/age').then((r) => r.json()).then((n) => { if (Number.isFinite(n)) exact = { age: n, at: Date.now() }; }).catch(() => null);
		const tick = setInterval(() => (time = Date.now()), 1000);
		return () => clearInterval(tick);
	});
</script>

<svelte:head>
	<title>jay.ax</title>
	<meta name="description" content="Full stack developer in the UK. I like servers and old BMWs." />
	<link rel="canonical" href="https://jay.ax/" />
	<meta name="theme-color" content="#c20605" />
	<meta property="og:type" content="website" />
	<meta property="og:site_name" content="jay.ax" />
	<meta property="og:title" content="jay" />
	<meta property="og:description" content="Full stack developer in the UK. I like servers and old BMWs." />
	<meta property="og:url" content="https://jay.ax/" />
	<meta property="og:image" content="https://jay.ax/social-card.png" />
	<meta property="og:image:width" content="1200" />
	<meta property="og:image:height" content="630" />
	<meta property="og:image:alt" content="///jay in white on black, with red slashes" />
	<meta name="twitter:card" content="summary_large_image" />
	<meta name="claude:search" content="Jay's personal site: homelab, cars, music and a guestbook." />
</svelte:head>

<main id="main" tabindex="-1">
	<section id="home">
		<div class="hero">
			<div class="intro arrive">
				<h1 aria-label={name}>
					<button class="slashes" aria-hidden="true" tabindex="-1" onclick={launch}>{#each '///' as s, i}<span style:--i={i}>{s}</span>{/each}</button><!--
					-->{#each name as letter, i}<span class="letter" aria-hidden="true" style:--i={i}>{letter}</span>{/each}
				</h1>
				<p class="tagline"><Fill text={tagline} /></p>
				<a class="button" href="/garage">See the garage</a>
				<a class="button quiet" href="#hello">Say hi</a>
			</div>
			<Portrait />
		</div>

		<div class="about arrive">
			<Now {time} />
			<div class="bio">
				{#each bio as p}<p><Fill text={live(p)} /></p>{/each}
			</div>
			<span class="ghost" aria-hidden="true">ax</span>
		</div>
	</section>

	<section id="homelab">
		<Teaser title="homelab" text={teasers.homelab} href="/homelab" button="See the homelab"><Server /></Teaser>
	</section>
	<section id="garage">
		<Teaser title="garage" text={teasers.garage} href="/garage" button="See the garage">
			{#if cover}<img src={cover.large} srcset="{cover.small} 480w, {cover.large} 1200w" sizes="(max-width: 48rem) 90vw, 30rem" alt="{cars[0].name}, {cover.title}" loading="lazy" />{/if}
		</Teaser>
	</section>
	{#if hasMusic}
		<section id="music"><Teaser title="music" text={teasers.music} href="/music" button="See what I'm playing" /></section>
	{/if}
	<section id="guestbook"><Guestbook /></section>

	<footer id="hello">
		<h2>say hi</h2>
		<ul>
			{#each links as l}
				<li>{#if l.href}<a class="button" href={l.href}>{l.label}</a>{:else}<span class="todo">{l.label}</span>{/if}</li>
			{/each}
		</ul>
		<p class="note">{email}</p>
	</footer>
</main>

<style>
	main { width: min(90%, 64rem); margin-inline: auto; }
	section, footer { position: relative; scroll-margin-top: 6rem; }
	section { margin-bottom: 7rem; }

	/* hero */
	.hero {
		display: grid; grid-template-columns: 1fr minmax(0, 27rem); gap: 3rem;
		align-items: center; padding-top: 9rem; margin-bottom: 6.5rem;
	}
	h1 {
		animation: none; position: relative; isolation: isolate; width: fit-content; white-space: nowrap;
		font: 600 clamp(5.5rem, 12vw, 8.5rem) / 1 var(--display); letter-spacing: -0.075em; margin-bottom: 1.5rem;
	}
	.slashes {
		position: absolute; z-index: -1; right: calc(100% - 0.12em); top: 50%; translate: 0 -54%;
		padding: 0; border: 0; background: none; cursor: inherit; -webkit-user-select: none; user-select: none;
		font: inherit; font-size: 1.32em; font-weight: 700; letter-spacing: -0.1em;
		color: transparent;
	}
	/* The slashes light up in turn, then the name flickers on like a garage strip light. */
	.slashes span { display: inline-block; -webkit-text-stroke: 2px var(--edge); animation: lit 0.35s calc(var(--i) * 0.13s) var(--ease) backwards; }
	.letter { display: inline-block; animation: flicker 0.75s calc(0.4s + var(--i) * 0.07s) linear backwards; }
	@keyframes lit { from { opacity: 0; translate: -0.15em 0; } }
	@keyframes flicker { 0% { opacity: 0; } 12% { opacity: 0.7; } 24% { opacity: 0.2; } 48% { opacity: 0.9; } 62% { opacity: 0.5; } 100% { opacity: 1; } }

	.tagline { font-size: clamp(1.1rem, 2.2vw, 1.3rem); max-width: 27rem; margin-bottom: 2rem; }

	/* about */
	.about { position: relative; display: grid; grid-template-columns: 4fr 7fr; gap: 4rem; align-items: center; }
	.bio { display: grid; gap: 1.1rem; line-height: 1.95; }
	.bio p { position: relative; }
	.ghost {
		position: absolute; z-index: -1; right: -8rem; top: -7rem; pointer-events: none; user-select: none;
		font: 700 20rem/0.8 var(--display); letter-spacing: -0.075em;
		color: transparent; -webkit-text-stroke: 2px var(--line); opacity: 0.8;
	}

	/* footer */
	footer { padding-bottom: 5rem; }
	ul { list-style: none; padding: 0; display: flex; flex-wrap: wrap; gap: 0.8rem; margin-bottom: 2.5rem; }
	.note { color: var(--ink); }

	/* no spare margin for the slashes to hang into: put them in line with the name */
	@media (max-width: 84rem) {
		.slashes { position: static; translate: none; font-size: 1em; margin-right: 0.12em; }
	}
	@media (max-width: 48rem) {
		section { margin-bottom: 5rem; }
		.hero { grid-template-columns: minmax(0, 1fr); padding-top: 5.5rem; gap: 2.5rem; margin-bottom: 4rem; }
		.about { grid-template-columns: minmax(0, 1fr); gap: 2.5rem; }
		.ghost { font-size: 10rem; right: -1rem; top: 0; }
		footer { padding-bottom: 7rem; }
	}
</style>
