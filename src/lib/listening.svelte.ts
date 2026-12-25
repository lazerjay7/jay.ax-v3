import type { Recent, Source, Track } from './music.ts';

/** The latest songs, kept up to date while the page is open. Call `start` when it opens; it returns a way to stop. */
export class Listening {
	#tracks = $state<Track[]>([]);
	#got = 0; // when the songs last arrived
	#busy = false;
	status = $state<'loading' | 'done' | 'failed'>('loading');
	clock = $state(0);
	source = $state<Source>('synced');

	// If the visitor's own connection drops, whatever was playing then has long finished.
	tracks = $derived(this.clock - this.#got > 600_000 ? this.#tracks.filter((t) => t.at) : this.#tracks);

	playing = $derived(this.tracks.find((t) => !t.at));
	past = $derived(this.tracks.filter((t) => t.at).slice(0, 6));

	#refresh = async () => {
		this.clock = Date.now();
		if (document.hidden || this.#busy) return;
		this.#busy = true;
		try {
			const res = await fetch('/api/music', { signal: AbortSignal.timeout(20000) });
			if (!res.ok) throw new Error(`${res.status}`);
			const data: Recent = await res.json();
			this.#tracks = data.tracks;
			this.source = data.source;
			this.status = 'done';
			this.#got = this.clock = Date.now();
		} catch {
			if (this.status !== 'done') this.status = 'failed'; // otherwise keep whatever was showing
		}
		this.#busy = false;
	};

	start() {
		this.#refresh();
		const t = setInterval(this.#refresh, 4000);
		document.addEventListener('visibilitychange', this.#refresh);
		return () => { clearInterval(t); document.removeEventListener('visibilitychange', this.#refresh); };
	}
}

/** How long ago a song was played, where `clock` is the time now in milliseconds. */
export function ago(t: Track, clock: number) {
	const m = Math.max(1, Math.round((clock / 1000 - t.at) / 60));
	return m < 60 ? `${m}m ago` : m < 1440 ? `${Math.round(m / 60)}h ago` : `${Math.round(m / 1440)}d ago`;
}
