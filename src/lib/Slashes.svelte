<span aria-hidden="true">{#each '///' as s, i}<i style:--i={i}>{s}</i>{/each}</span>

<style>
	span { color: var(--accent); font-weight: 700; letter-spacing: -0.1em; }
	i { display: inline-block; font-style: normal; transform-origin: 50% 80%; animation: level 0.9s calc(var(--i) * -0.35s) ease-in-out 5; } /* then stays still */
	@keyframes level { 0%, 100% { transform: none; } 50% { transform: scaleY(0.45); } }
</style>
