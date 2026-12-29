<script lang="ts">
	import { BETA } from '$app/env/public';
	import { version } from '../../package.json';
	import { branch, compare, recheck } from './beta.svelte.ts';
	import { changelog } from './changelog.ts';
	import { beta, home } from './content.ts';

	let dialog = $state<HTMLDialogElement>()!;
	let fresh = $state(false); // just opened
	const open = () => {
		fresh = true;
		dialog.showModal();
		if (BETA) compare(); // the page may have been open a while
	};
	const date = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
</script>

<button class="version" aria-haspopup="dialog" aria-label="Version {version}, see what's changed" onclick={open}>v{version}</button>

<dialog bind:this={dialog} aria-labelledby="changelog" onclick={(e) => e.target === dialog && dialog.close()}>
	<div class="box">
		<h2 id="changelog">Changelog</h2>
		<!-- Can be scrolled with the keyboard, so it needs to take focus. It gets it on opening, when an outline would look like a mistake. -->
		<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
		<div class={['list', { fresh }]} role="region" aria-labelledby="changelog" tabindex="0" onblur={() => (fresh = false)}>
			{#each changelog as c}
				<section>
					<h3>v{c.version} <time datetime={c.date}>{date.format(new Date(c.date))}</time></h3>
					<ul>{#each c.changes as change}<li>{change}</li>{/each}</ul>
				</section>
			{/each}
		</div>
		{#if BETA}<p>This is the beta site{branch.words && `: ${branch.words}`}. <button class="again" onclick={recheck}>Check again</button> or <a href={home}>go to the real one</a></p>
		{:else}<p>Want to see what's coming? <a href={beta}>Have a look at the beta site</a></p>{/if}
		<button class="button quiet" onclick={() => dialog.close()}>Close</button>
	</div>
</dialog>

<style>
	.version { font: inherit; letter-spacing: inherit; color: inherit; background: none; border: 0; padding: 0.6rem; margin: -0.6rem; cursor: pointer; pointer-events: auto; text-decoration: underline dotted; text-underline-offset: 0.3em; }
	.version:hover { color: var(--accent); }
	.again { font: inherit; color: inherit; background: none; border: 0; padding: 0; text-decoration: underline; cursor: pointer; }
	.again:hover { color: var(--accent); }
	dialog { pointer-events: auto; font-size: 0.9375rem; }
	.box { display: flex; flex-direction: column; align-items: flex-start; gap: 1.5rem; width: min(92vw, 32rem); max-height: min(85dvh, 40rem); padding: 2rem; border-radius: 20px; background: var(--bg); }
	h2 { font-size: 1.75rem; margin: 0; }
	.list { width: 100%; min-height: 0; overflow-y: auto; overscroll-behavior: contain; display: grid; gap: 1.5rem; }
	.fresh { outline: none; }
	h3 { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 0.3rem 1rem; font-size: 1rem; margin-bottom: 0.6rem; }
	time { font-weight: 400; font-size: 0.8125rem; color: var(--soft); padding-right: 0.75rem; }
	ul { padding-left: 1.2rem; }
	li::marker { color: var(--accent); }
</style>
