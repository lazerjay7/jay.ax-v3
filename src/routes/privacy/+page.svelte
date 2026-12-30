<script lang="ts">
	import { discord, email } from '#lib/content.ts';
	import Page from '#lib/Page.svelte';

	// Change this whenever the policy changes. It has to match what the site really does.
	const updated = { iso: '2026-12-30', text: '30 December 2026' };
</script>

<Page title="privacy" path="/privacy" about="What jay.ax stores about visitors, why, and how to get it deleted.">
	<div class="policy">
		<p>Last updated <time datetime={updated.iso}>{updated.text}</time></p>

		<h2>The short version</h2>
		<p>If you sign the guestbook, I keep your Discord ID and what you wrote or drew. You can remove it any time. No ads, analytics or tracking, and I don't sell data.</p>

		<h2>Who runs this</h2>
		<p>I'm Taylor, or Jay online. This is my site and I'm responsible for the data on it. For anything about privacy, email <a href="mailto:{email}">{email}</a>.</p>

		<h2>If you sign the guestbook</h2>
		<p>Logging in with Discord shares your basic profile with the site. I use your Discord ID and display name, and ignore the rest. I don't get your password, email, messages or servers. If you log in but don't sign, nothing about you is saved on the server.</p>
		<p>When you sign, I store:</p>
		<ul>
			<li>your Discord ID, so each account gets one signature and you can change or remove yours</li>
			<li>the name, message and drawing you chose to add</li>
			<li>when you signed, and whether I've approved it</li>
		</ul>
		<p>Once I approve it, your name, message and drawing are public. Your Discord ID and the date aren't shown to anyone but me and anyone helping me run the site. Please don't put anything private in your signature.</p>
		<p>UK law asks for a legal reason to hold this. Mine is "legitimate interests": running a guestbook that people choose to sign, without spam. You never have to sign, and the rest of the site works without it. Nothing is decided about you automatically.</p>

		<h2>What's kept in your browser</h2>
		<ul>
			<li><strong>Login cookie:</strong> holds your Discord ID and display name, so you stay logged in. It lasts 30 days, or until you log out.</li>
			<li><strong>Login check:</strong> a random code that keeps the login safe. It's deleted when you come back from Discord, or after 10 minutes.</li>
			<li><strong>Theme:</strong> only if you pick light or dark. Switch back to auto and it's deleted.</li>
			<li><strong>Unfinished signature:</strong> only if your login runs out while you're signing. It goes when you return to the form or close the tab.</li>
		</ul>
		<p>None of these track you, so there's no cookie banner.</p>

		<h2>Who else is involved</h2>
		<ul>
			<li><strong>Discord</strong> handles the login, and can process your information outside the UK. See <a href="https://discord.com/privacy">Discord's privacy policy</a>.</li>
			<li><strong>A hosting company</strong> provides the server this runs on.</li>
			<li><strong>Discord and Spotify</strong> can supply the picture next to my Discord status. Your browser gets it straight from them, so they see your IP address, as they would on any site. See <a href="https://www.spotify.com/privacy">Spotify's privacy policy</a>. Album covers come from this site instead.</li>
		</ul>
		<p>The server needs your IP address to send you pages, but the site doesn't keep a record of visits. I don't share guestbook information with anyone else, unless the law says I have to.</p>

		<h2>How long it's kept</h2>
		<p>Your signature stays until you or I remove it, or the guestbook closes. A removed signature disappears from the site straight away, but can stay in backups until those are replaced.</p>

		<h2>Getting it changed or deleted</h2>
		<p>Log in to the <a href="/#guestbook">guestbook</a> and use "Sign again" or "Remove mine". If you can't log in, email me or <a href="https://discord.com/users/{discord.id}">message me on Discord</a>, and I'll do it for you. I may need to check that the account is yours.</p>
		<p>You can also ask for a copy of what I hold, ask me to correct it or limit how I use it, or object to me having it. It's free, and I'll reply within a month.</p>
		<p>If something's wrong, tell me and I'll fix it. You can also complain to the <a href="https://ico.org.uk/make-a-complaint/">Information Commissioner's Office</a>, the UK's privacy regulator.</p>

		<h2>Changes</h2>
		<p>If this changes, I'll update this page and the date at the top.</p>
	</div>
</Page>

<style>
	.policy { max-width: 44rem; }
	h2 { font-size: 1.25rem; letter-spacing: -0.03em; line-height: 1.3; margin: 2.75rem 0 0.8rem; }
	p { margin-bottom: 1rem; }
	ul { display: grid; gap: 0.5rem; padding-left: 1.2rem; margin-bottom: 1rem; }
	li::marker { color: var(--accent); }
	strong { color: var(--ink); font-weight: 600; }
	a { overflow-wrap: anywhere; }
	a:hover { color: var(--accent); }
</style>
