// The owner's listening, from ListenBrainz: https://listenbrainz.readthedocs.io/en/latest/users/api/
// Answers are shared between visitors, so a busy day here doesn't mean a busy day there.
import { Agent, request } from 'node:https';
import { MUSIC_FROM } from '$app/env/private';
import { changelog } from '#lib/changelog.ts';
import { listenbrainz } from '#lib/content.ts';
import { ranges, type Range, type Recent, type Source, type Top, type Track } from '#lib/music.ts';
import { animated } from './animated.ts';
import { appleCover, appleVideo, cover, type Size, type Stored } from './covers.ts';
import { fromApple, genres, year, type Meta } from './genres.ts';
import { add, count, newest, page, type Listen } from './listens.ts';
import { fresh, read, save, stored } from './lookups.ts';
import { behind, merge, seen } from './plays.ts';

type Art = { caa_id?: number | null; caa_release_mbid?: string | null };
export type RawAlbum = Art & { release_group_name: string; release_group_mbid?: string | null; artist_name: string; listen_count: number };
export type RawSong = Art & { track_name: string; artist_name: string; release_name?: string | null; recording_mbid?: string | null; listen_count: number };
export type RawArtist = { artist_name: string; artist_mbid?: string | null; listen_count: number };
export type RawTrack = {
	listened_at?: number;
	track_metadata: { track_name: string; artist_name: string; release_name?: string; additional_info?: { release_artist_name?: string; duration_ms?: number; duration?: number }; mbid_mapping?: (Art & { recording_mbid?: string; release_group_mbid?: string; artists?: { artist_credit_name: string; artist_mbid?: string }[] }) | null };
};
type Song = { artistId?: number; artistName: string; trackName?: string; collectionName?: string; collectionArtistName?: string; artistViewUrl?: string; artworkUrl100?: string; trackViewUrl?: string; collectionViewUrl?: string; primaryGenreName?: string; releaseDate?: string };

type Kept = { until: number; value: Promise<unknown>; good?: { v: unknown } };
const kept = new Map<string, Kept>();

/**
 * Remembers an answer for `secs`, shared by everyone who asks. A failure is remembered too, for a minute
 * at most (5 seconds if `secs` depends on the answer), so a service that's struggling isn't asked again by every visitor. Until a refresh works,
 * the last good answer is used. `secs` can depend on the answer.
 */
function keep<T>(key: string, secs: number | ((v: T) => number), get: () => Promise<T>): Promise<T> {
	const old = kept.get(key);
	if (old && old.until > Date.now()) return old.value as Promise<T>;
	// Infinity means still being fetched, so it's always shared.
	const entry: Kept = { until: Infinity, value: Promise.resolve(), good: old?.good };
	entry.value = get().then(
		(v) => {
			entry.good = { v };
			entry.until = Date.now() + (typeof secs === 'number' ? secs : secs(v)) * 1000;
			return v;
		},
		(e) => {
			entry.until = Date.now() + (typeof secs === 'number' ? Math.min(secs, 60) : 5) * 1000;
			if (entry.good) return entry.good.v;
			throw e;
		}
	);
	kept.delete(key); // so the oldest is always first
	kept.set(key, entry);
	if (kept.size > 200) kept.delete(kept.keys().next().value!);
	return entry.value as Promise<T>;
}

/** Like `keep`, but the last good answer is on disk too, for when a service is down just after a restart. */
function keepSaved<T>(key: string, secs: number, get: () => Promise<T>): Promise<T> {
	if (!kept.has(key)) {
		const old = read<T>([key]).get(key);
		if (old?.value) kept.set(key, { until: 0, value: Promise.resolve(), good: { v: old.value } });
	}
	return keep(key, secs, async () => {
		const v = await get();
		save([[key, v]]);
		return v;
	});
}

/** The answer to `next`, which is `key` being refreshed. If that's slow, the last good one does for now. */
async function prompt<T>(key: string, next: Promise<T>): Promise<T> {
	const old = kept.get(key)?.good as { v: T } | undefined;
	if (!old) return next;
	const got = await within(300, next);
	return got === 'slow' ? old.v : got;
}

const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));

// Connecting to ListenBrainz can take 8 seconds or more, which is slower than my E46 gets to 60. Once connected, it answers
// in a tenth of one. So everything shares one connection, which stays open as long as it's used every 15 seconds. `fetch` would close it after 4.
const line = new Agent({ keepAlive: true, maxSockets: 1, autoSelectFamilyAttemptTimeout: 2000 });
const CONNECT = 12_000;
const ANSWER = 3000;
// ListenBrainz can block anyone who doesn't say how to reach them.
const AGENT = `jay.ax-music/${changelog[0].version} ( https://jay.ax )`;
const open = new WeakSet<object>(); // connections that are ready to use

function send(path: string, body?: unknown) {
	return new Promise<{ status: number; wait: number; json: boolean; text: string }>((done, fail) => {
		const data = body ? JSON.stringify(body) : undefined;
		const req = request(`https://api.listenbrainz.org/1/${path}`, {
			agent: line, method: data ? 'POST' : 'GET',
			headers: { 'user-agent': AGENT, ...(data ? { 'content-type': 'application/json', 'content-length': Buffer.byteLength(data) } : {}) }
		});
		let timer: ReturnType<typeof setTimeout>;
		const limit = (ms: number) => {
			clearTimeout(timer);
			timer = setTimeout(() => req.destroy(new Error('ListenBrainz is too slow')), ms);
		};
		// Waiting for a turn doesn't count, and connecting gets longer than answering does.
		req.on('socket', (socket) => {
			// `req.reusedSocket` isn't set on a request that waited for its turn, only on one that found the connection free.
			if (open.has(socket)) return limit(ANSWER);
			limit(CONNECT);
			socket.once('secureConnect', () => {
				open.add(socket);
				limit(ANSWER);
			});
		});
		req.on('close', () => clearTimeout(timer));
		req.on('error', fail);
		req.on('response', (res) => {
			let text = '';
			res.setEncoding('utf8').on('data', (part) => (text += part)).on('error', fail);
			res.on('end', () => done({ status: res.statusCode ?? 0, wait: Number(res.headers['x-ratelimit-reset-in']) || 5, json: !!res.headers['content-type']?.includes('json'), text }));
		});
		req.end(data);
	});
}

// ListenBrainz allows one request a second: https://listenbrainz.readthedocs.io/en/latest/users/api/#rate-limiting
let free = 0; // when the next one can go
async function turn() {
	const at = Math.max(Date.now(), free);
	free = at + 1000;
	await sleep(at - Date.now());
}

// While it's fighting off scrapers, it answers anyone now and then with a "Verifying your browser" page, as a 200. That's often
// gone soon, so everything stops for 30 seconds, then twice as long each time it's still there, up to half an hour.
const REFUSED = 30_000;
let refused = { until: 0, wait: REFUSED };

/** The same answer from the copy of the site at MUSIC_FROM. It has them ready, so ListenBrainz only gets asked once for both. */
async function borrow(what: string) {
	const res = await fetch(`${MUSIC_FROM}/api/listenbrainz/${what}`, { signal: AbortSignal.timeout(CONNECT) });
	if (!res.ok) throw new Error(`the other site said ${res.status}`);
	return res.json();
}

// ListenBrainz sometimes leaves a request on read, then answers the next one at once.
// So a silent one is retried on the next turn, but an error or "too many requests" gets some room first.
async function ask(path: string, body?: unknown) {
	if (MUSIC_FROM && path.startsWith(mine)) return borrow(path.slice(mine.length));
	let start = 0;
	for (let left = 3; ; left--) {
		let pause = 0;
		if (Date.now() >= refused.until) await turn();
		if (Date.now() < refused.until) throw new Error('ListenBrainz is refusing this server for now');
		start ||= Date.now();
		try {
			const { status, wait, json, text } = await send(path, body);
			if (status === 200 && !json) {
				left = 0;
				// Any others already on their way don't count as asking again.
				if (Date.now() >= refused.until) {
					refused = { until: Date.now() + refused.wait, wait: Math.min(refused.wait * 2, 1800_000) };
					console.warn(`[music] ListenBrainz wants to verify a browser, so it's left alone until ${new Date(refused.until).toISOString()}`);
				}
				throw new Error('ListenBrainz wants to verify a browser');
			}
			if (status < 300) refused.wait = REFUSED;
			if (status === 204) return null; // nothing worked out for this period yet
			if (status >= 200 && status < 300) {
				const answer = JSON.parse(text);
				return answer.payload ?? answer;
			}
			if (status === 429) {
				pause = Math.min(wait, 10) * 1000;
				left = Math.min(left, 1); // once more, after the wait
			} else if (status < 500) left = 0; // asking again won't help
			else pause = 1000;
			throw new Error(`ListenBrainz ${status}`);
		} catch (e) {
			if (left <= 0 || Date.now() - start > CONNECT) throw e;
			await sleep(pause);
		}
	}
}

/** An answer if it comes in time, or 'slow'. It carries on in the background, ready for the next time it's needed. */
const within = <T>(ms: number, answer: Promise<T>) => Promise.race([answer, sleep(ms).then(() => 'slow' as const)]);

const user = encodeURIComponent(listenbrainz);
const mine = `user/${user}/`;
const link = (kind: string, id?: string | null) => (id ? `https://listenbrainz.org/${kind}/${id}/` : undefined);
const find = (a: Art | null | undefined, size: Size) =>
	a?.caa_id && a.caa_release_mbid ? cover(a.caa_release_mbid, a.caa_id, size) : null;

const plain = (text = '') => text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

// Apple Music ends these with "- Single" or "- EP".
const bare = (album = '') => album.replace(/ - (Single|EP)$/, '');

const byArtist = new Map<string, string[]>(); // genres of artists seen so far, for their songs that aren't matched

type Known = { genres: string[]; year: number; artist: string; artistGenres: string[] };

/**
 * Genres and years from ListenBrainz, by MusicBrainz ID. Each is stored, so only new ones are asked about, all at once.
 * Old ones are used as they are and refreshed in the background. They're extras, so without them the rest still shows.
 */
async function details(kind: 'recording' | 'release_group', ids: (string | null | undefined)[]): Promise<Record<string, Known>> {
	const wanted = [...new Set(ids.filter((id) => !!id) as string[])].sort();
	const key = (id: string) => `${kind}\n${id}`;
	const saved = read<Known>(wanted.map(key));
	const known: Record<string, Known> = {};
	for (const id of wanted) {
		const old = saved.get(key(id))?.value;
		if (old) known[id] = old;
	}
	// Tags get added over time, so something without a genre is tried again sooner.
	const missing = wanted.filter((id) => !fresh(saved.get(key(id)), !!known[id]?.genres.length));
	if (missing.length) {
		const asking = keep(`${kind}\n${missing}`, 86400, async () => {
			const inc = 'artist tag release';
			const found: Record<string, Meta> = await (kind === 'recording'
				? ask('metadata/recording/', { recording_mbids: missing, inc })
				: ask(`metadata/release_group/?${new URLSearchParams({ release_group_mbids: missing.join(), inc })}`));
			const answers: Record<string, Known> = {};
			for (const [id, m] of Object.entries(found ?? {})) {
				answers[id] = { genres: genres(m), year: year(m), artist: m.artist?.name ?? '', artistGenres: genres({ tag: { artist: m.tag?.artist } }) };
			}
			save(missing.map((id) => [key(id), answers[id]]));
			return answers;
		}).catch(() => ({}));
		if (missing.some((id) => !saved.has(key(id)))) Object.assign(known, await asking);
	}
	for (const { artist, artistGenres } of Object.values(known)) if (artist && artistGenres.length) byArtist.set(plain(artist), artistGenres);
	return known;
}

const genresOf = (known: Known | undefined, ...artists: (string | undefined)[]) =>
	known?.genres.length ? known.genres : (artists.map((a) => byArtist.get(plain(a))).find((g) => g) ?? []);

/** A song, or a whole album when there's no `name`. `lead` is the album's main artist, if that's someone else. */
type Wanted = { artist: string; lead?: string; name?: string; album?: string | null };

/**
 * ListenBrainz has no cover for music it hasn't matched to MusicBrainz, which for small artists can be never.
 * Apple's public search fills in, for recent songs and the top lists alike. It's also where everything links to,
 * wherever its cover came from. ListenBrainz is only linked when Apple doesn't have something.
 */
function apple({ artist, lead = artist, name, album }: Wanted) {
	const key = `apple\n${artist}\n${name ?? ''}\n${album}`;
	const look = async () => {
		// Songs on an album can add guests to its artist: "Pola & Bryson & Jelani Blackman". But "Cardboard Box" isn't "Cardboard", whatever the recycling bin says.
		const led = (who = '') => plain(who) === plain(lead) || (who.toLowerCase().startsWith(lead.toLowerCase()) && /^(,| &| feat)/i.test(who.slice(lead.length)));
		const onAlbum = (songs: Song[]) => {
			if (!plain(lead) || !plain(album ?? '')) return null;
			const theirs = songs.filter((x) => led(x.artistName) || led(x.collectionArtistName));
			const song = theirs.find((x) => plain(x.collectionName) === plain(album!)) ?? theirs.find((x) => plain(bare(x.collectionName)) === plain(bare(album!)));
			return song?.artworkUrl100 && song.collectionViewUrl ? { cover: song.artworkUrl100, url: song.collectionViewUrl.split('?')[0], ...about(song) } : null;
		};
		// Only ever the same artist: ideally this song on this album, then the song on another.
		const bySong = (songs: Song[]) => {
			const theirs = songs.filter((x) => [artist, lead].some((who) => plain(x.artistName) === plain(who)) && plain(x.trackName) === plain(name));
			const song = theirs.find((x) => plain(x.collectionName) === plain(album ?? '')) ?? theirs[0];
			return song?.artworkUrl100 && song.trackViewUrl ? { cover: song.artworkUrl100, url: song.trackViewUrl, ...about(song) } : null;
		};
		const pick = name ? bySong : onAlbum;
		// Albums are looked for through their songs too, because Apple's album search misses some that its song search finds.
		const term = `${artist} ${name ?? bare(album ?? '')}`;
		const first = pick(await search(term));
		if (first) return first;
		// Songs by several artists often can't be found by name, but their album can, under its main artist.
		if (name && album && plain(lead)) {
			const other = onAlbum(await search(`${lead} ${bare(album)}`));
			if (other) return other;
		}
		// Small artists can be missing from the search altogether, so look through the songs of everyone with that name.
		const named = (plain(lead) ? await search(lead, 'musicArtist') : []).filter((x) => x.artistId && plain(x.artistName) === plain(lead)).slice(0, 10);
		const found = named.length ? pick(await itunes('lookup', { id: named.map((x) => x.artistId).join(), entity: 'song', limit: '200', sort: 'recent' })) : null;
		return found ?? pick(await search(term, 'song', 'GB'));
	};
	return keep(key, 86400, () => stored(key, look)).catch(() => null);
}

/**
 * An artist's page on Apple Music. Many artists share a name, so it's found through one of their songs that was played.
 */
async function appleArtist(artist: string, played: RawSong[]): Promise<string | null> {
	const look = async () => {
		for (const s of played.filter((s) => plain(s.artist_name) === plain(artist)).slice(0, 3)) {
			const url = (await apple({ artist, name: s.track_name, album: s.release_name }))?.url ?? '';
			const id = /[?&]i=(\d+)/.exec(url)?.[1] ?? /\/(\d+)(?:\?|$)/.exec(url)?.[1];
			const page = id && (await itunes('lookup', { id })).find((x) => plain(x.artistName) === plain(artist))?.artistViewUrl;
			if (page) return page.split('?')[0];
		}
		return null;
	};
	const key = `artist\n${artist}`;
	return keep(key, 86400, () => stored(key, look)).catch(() => null);
}

const about = (x: Song) => ({ genres: x.primaryGenreName ? [fromApple(x.primaryGenreName)] : [], year: Number(x.releaseDate?.slice(0, 4)) || 0 });

const NONE: Stored = { src: '', waiting: false };

/** Apple's cover, stored here like the others. A new one usually arrives within a second, so it's given that long. */
async function art(url: string | undefined, size: Size): Promise<Stored> {
	if (!url) return NONE;
	for (let left = 5; ; left--) {
		const got = appleCover(url, size);
		if (got.src || !got.waiting || !left) return got;
		await sleep(200);
	}
}

/** The animated cover of an album on Apple Music, if it has one. It's an extra, so nothing waits long for it. */
async function moving(url: string | undefined, ms: number): Promise<Stored> {
	if (!url) return NONE;
	const id = url.split('?')[0];
	const look = () => animated(id).catch((e) => {
		console.warn('[music] animated cover:', e.message);
		throw e;
	});
	const found = await within(ms, keep(`animated\n${id}`, 86400, look).catch(() => null));
	return found === 'slow' ? { src: '', waiting: true } : found ? appleVideo(found) : NONE;
}

// The owner's Apple Music is the US one, so that's where their songs are most likely to be.
const search = (term: string, entity = 'song', country = 'US') =>
	itunes('search', { term, media: 'music', entity, country, limit: entity === 'song' ? '25' : '50' });

// Apple only allows about 20 of these a minute. A top song and its album often need the same one, so it's shared.
function itunes(path: 'search' | 'lookup', params: Record<string, string>): Promise<Song[]> {
	const url = `https://itunes.apple.com/${path}?${new URLSearchParams({ country: 'US', ...params })}`;
	return keep(url, 60, async () => {
		const res = await fetch(url, { signal: AbortSignal.timeout(4000) });
		if (!res.ok) throw new Error(`Apple ${res.status}`);
		return (await res.json()).results;
	});
}

const STALE = 10 * 60_000;
const SHOWN = 7; // the song playing now, then six more

const same = (a: RawTrack, b: RawTrack) =>
	a.track_metadata.track_name === b.track_metadata.track_name && a.track_metadata.artist_name === b.track_metadata.artist_name;

function albumName(album = '', song: string) {
	const name = bare(album);
	return plain(name) === plain(song) ? '' : name;
}

let heard = 0; // when something was last playing

// What's playing is checked often. When it stops, that can just be the gap before the next song, so for a minute it's
// checked more. After that it's checked less, but still often enough to keep the connection open.
const pace = (playing: boolean) => (playing ? 7 : Date.now() - heard < 60_000 ? 3 : 11);

// The time is kept because an outage can make this an old answer.
const playingNow = () =>
	keep('playing', ({ track }) => pace(!!track), async () => {
		const answer = await ask(`${mine}playing-now`);
		const first = answer?.listens?.[0];
		const m = first?.track_metadata;
		const track: RawTrack | undefined = typeof m?.track_name === 'string' && typeof m.artist_name === 'string' ? first : undefined;
		if (track) heard = Date.now();
		return { got: (answer?.got as number) ?? Date.now(), track }; // a borrowed one says how old it is
	}).catch(() => null);

const RECENT = 25;
let down = false; // whether the last try at the history failed

/** The songs before this one. If they're slow to refresh, the last ones do for now, so they never hold up a new song. */
const history = () =>
	prompt('history', keepSaved('history', 60, async (): Promise<RawTrack[]> => {
		try {
			const listens: Listen[] = (await ask(`${mine}listens?count=${RECENT}`))?.listens ?? [];
			down = false;
			// Some of these never showed as playing, so this is the first the site hears of them. Only once it has all the older
			// ones, though: `sync` starts from the newest it finds.
			if (kept.get('listens')?.good) add(listens);
			return listens;
		} catch (e) {
			down = true;
			throw e;
		}
	}));

const PAGE = 200; // more than this can take too long to arrive
const PAGES = 200;
let dug = 0; // when it last went back a whole month

/**
 * Brings the site's own copy of the listens up to date. The first time, it goes back through all of them, up to 40,000.
 * After that it only needs the last few days, because they can be logged late or changed. Once a day it's the last month, for
 * a phone that's been offline for a while.
 */
const sync = () =>
	keep('listens', 1800, async () => {
		const deep = Date.now() - dug > 86400_000;
		const from = newest() - (deep ? 30 : 3) * 86400;
		const got: Listen[] = [];
		for (let page = 0; page < PAGES; page++) {
			const before = got.at(-1)?.listened_at;
			const { listens = [] }: { listens?: Listen[] } = (await ask(`${mine}listens?count=${PAGE}${before ? `&max_ts=${before + 1}` : ''}`)) ?? {};
			got.push(...listens); // the last one comes round again, along with any others from that second
			if (listens.length < PAGE || listens.at(-1)!.listened_at < from) break;
		}
		add(got); // all at once, because stopping halfway would leave a gap that never gets filled
		if (deep) dug = Date.now();
	});

/**
 * Keeps an eye on what's playing even when nobody's on the site, so that plays.ts misses nothing.
 * It also gets every period's top lists ready ahead of time, covers and all, so no visitor has to wait for them.
 * Returns a way to stop.
 */
export function watch() {
	if (!listenbrainz) return () => {};
	const timer = setInterval(() => {
		// Nothing waits for this, so an error that isn't caught here would take the whole site down.
		playingNow()
			.then((now) => { if (now) seen(now.got, now.track); })
			.catch((e) => console.warn("[music] couldn't note what's playing:", e instanceof Error ? e.message : e));
	}, 4000);
	let next: ReturnType<typeof setTimeout>;
	let stopped = false;
	const warm = async () => {
		let waiting = false;
		await sync().catch((e) => console.warn("[music] couldn't update the listens:", e.message));
		for (const range of ranges) waiting = (await top(range).catch(() => null))?.waiting || waiting;
		if (!stopped) next = setTimeout(warm, waiting ? 60_000 : 10 * 60_000);
	};
	void warm();
	return () => { stopped = true; clearInterval(timer); clearTimeout(next); line.destroy(); };
}

let last: string | undefined; // what was playing when the history was last fetched

/** The song playing now and the ones before it. A song is only logged around when the next one starts, so that's when to look. */
async function latest() {
	const now = await playingNow();
	// If this is from before an outage, whatever was playing then has long finished.
	const playing = now && Date.now() - now.got < STALE ? now.track : undefined;
	const id = playing ? `${playing.track_metadata.artist_name}\n${playing.track_metadata.track_name}` : '';
	if (now && id !== last) {
		const old = kept.get('history');
		if (last !== undefined && old && old.until !== Infinity) old.until = 0;
		last = id;
	}
	let logged: RawTrack[] = [];
	let failure: unknown;
	try {
		logged = await history();
	} catch (e) {
		failure = e;
	}
	const played = merge(logged);
	if (failure && !played.length) throw failure;
	const source: Source = down ? 'down' : behind(logged) ? 'behind' : 'synced';
	return { playing, played, source };
}

/** Answers `borrow`. Nothing is asked for that this site wouldn't have asked for itself. */
export async function lend(what: string, params: URLSearchParams) {
	if (what === 'playing-now') {
		const now = await playingNow();
		return now && { got: now.got, listens: now.track ? [now.track] : [] };
	}
	if (what !== 'listens') return null;
	if (Number(params.get('count')) === RECENT) {
		// An outage here is an outage there too.
		return (await latest()).source === 'down' ? null : { listens: await history() };
	}
	await sync();
	return { listens: page(PAGE, Number(params.get('max_ts')) || undefined) };
}

export async function recent(): Promise<Recent> {
	const { playing, played, source } = await latest();
	// A song is often logged while it's still playing. Show it once, with the logged copy's cover and link.
	const shown =
		playing && played[0] && same(playing, played[0])
			? [{ ...played[0], listened_at: 0 }, ...played.slice(1, SHOWN)]
			: [...(playing ? [playing] : []), ...played].slice(0, SHOWN);
	let waiting = false;
	const found = await within(1000, details('recording', shown.map((t) => t.track_metadata.mbid_mapping?.recording_mbid)));
	if (found === 'slow') waiting = true;
	const metas = found === 'slow' ? {} : found;
	const tracks = await Promise.all(
		shown.map(async (t): Promise<Track> => {
			const m = t.track_metadata;
			const small = find(m.mbid_mapping, 'small');
			// The song playing now is shown large. Its small cover is for the homepage, and for when it moves down the list.
			const large = t.listened_at ? null : find(m.mbid_mapping, 'large');
			waiting ||= !!small?.waiting || !!large?.waiting;
			const own = large?.src || small?.src;
			const info = m.additional_info;
			const meta = metas[m.mbid_mapping?.recording_mbid ?? ''];
			const known = genresOf(meta, m.artist_name, info?.release_artist_name);
			// A new song shows up straight away. If Apple is slow, its cover follows the next time the page asks.
			// If only its link is missing, there's less of a wait.
			const asked = await within(own && known.length ? 300 : 1500, apple({ artist: m.artist_name, lead: info?.release_artist_name || undefined, name: m.track_name, album: m.release_name }));
			if (asked === 'slow') waiting = true;
			const other = asked === 'slow' ? null : asked;
			const theirs = own ? NONE : await art(other?.cover, t.listened_at ? 'small' : 'large');
			const thumb = t.listened_at ? '' : small?.src || (!own && other && appleCover(other.cover, 'small').src);
			const video = t.listened_at ? NONE : await moving(other?.url, 300);
			waiting ||= theirs.waiting || video.waiting;
			return {
				name: m.track_name, artist: m.artist_name, at: t.listened_at ?? 0,
				album: albumName(m.release_name, m.track_name),
				length: Math.round(info?.duration_ms ? info.duration_ms / 1000 : (info?.duration ?? 0)),
				cover: own || theirs.src, thumb: thumb || undefined, animated: video.src || undefined,
				url: other?.url ?? link('track', m.mbid_mapping?.recording_mbid),
				genres: known.length ? known : (other?.genres ?? []), year: meta?.year || other?.year || 0
			};
		})
	);
	return { tracks, source, waiting };
}

/** A period's top lists, and MusicBrainz's details of what's in them. */
const listed = (range: Range) =>
	prompt(`top\n${range}`, keep(`top\n${range}`, ({ waiting }) => (waiting ? 2 : 60), async () => {
		// If ListenBrainz is slow or down, what's here already still counts. The very first time that's nothing.
		const synced = await within(4000, sync().catch((e: Error) => e));
		const lists = count(range);
		if (synced instanceof Error && !lists.songs.length) throw synced;
		// The last lists stay up until these are ready to show.
		const metas = await within(4000, Promise.all([
			details('release_group', lists.albums.map((a) => a.release_group_mbid)),
			details('recording', lists.songs.map((s) => s.recording_mbid))
		]));
		const none: Record<string, Known> = {};
		return { ...lists, metas: metas === 'slow' ? [none, none] : metas, waiting: synced === 'slow' || metas === 'slow' };
	}));

export async function top(range: Range): Promise<Top> {
	const { albums: rawAlbums, songs: played, artists: rawArtists, metas: [albumMetas, songMetas], waiting: unfinished } = await listed(range);
	let waiting = unfinished;

	// The stored cover and MusicBrainz's genres, with Apple's for whichever is missing.
	// The lists don't wait long for Apple: the page asks again shortly.
	const extras = async (a: Art, size: Size, meta: Known | undefined, wanted: Wanted) => {
		const own = find(a, size);
		waiting ||= !!own?.waiting;
		const known = genresOf(meta, wanted.artist);
		const large = size === 'large';
		const mine = { cover: own?.src ?? '', thumb: (large && find(a, 'small')?.src) || undefined, genres: known, year: meta?.year ?? 0 };
		const other = await within(2000, apple(wanted));
		if (other === 'slow') waiting = true;
		if (other === 'slow' || !other) return mine;
		const [theirs, video] = await Promise.all([mine.cover || own?.waiting ? NONE : art(other.cover, size), wanted.name ? NONE : moving(other.url, 2000)]);
		waiting ||= theirs.waiting || video.waiting;
		return {
			genres: known.length ? known : other.genres, year: mine.year || other.year,
			cover: mine.cover || theirs.src, thumb: mine.cover || own?.waiting ? mine.thumb : (large && appleCover(other.cover, 'small').src) || undefined, animated: video.src || undefined, url: other.url
		};
	};
	const [albums, songs] = await Promise.all([
		Promise.all(rawAlbums.map(async (a) => ({
			name: a.release_group_name, artist: a.artist_name, url: link('album', a.release_group_mbid), plays: a.listen_count,
			...(await extras(a, 'large', albumMetas[a.release_group_mbid ?? ''], { artist: a.artist_name, album: a.release_group_name }))
		}))),
		Promise.all(played.slice(0, 5).map(async (s) => ({
			name: s.track_name, artist: s.artist_name, url: link('track', s.recording_mbid), plays: s.listen_count,
			...(await extras(s, 'small', songMetas[s.recording_mbid ?? ''], { artist: s.artist_name, name: s.track_name, album: s.release_name }))
		})))
	]);
	// Each play counts once, towards the song's best fit. Songs with no known genre are left out.
	const totals = new Map<string, number>();
	played.forEach((s, i) => {
		const [name] = songs[i]?.genres ?? genresOf(songMetas[s.recording_mbid ?? ''], s.artist_name);
		if (name) totals.set(name, (totals.get(name) ?? 0) + s.listen_count);
	});
	const topGenres = [...totals].map(([name, plays]) => ({ name, plays })).sort((a, b) => b.plays - a.plays).slice(0, 5);
	const artists = await Promise.all(rawArtists.map(async (a) => {
		const page = await within(2000, appleArtist(a.artist_name, played));
		if (page === 'slow') waiting = true;
		return { name: a.artist_name, url: (page !== 'slow' && page) || link('artist', a.artist_mbid), plays: a.listen_count };
	}));
	return { albums, songs, artists, genres: topGenres, waiting };
}
