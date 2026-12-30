// The site's own copy of every listen, and the top lists added up from it. ListenBrainz makes lists too, but they can be days
// old or missing. Kept in music.db, in a table of its own. Nothing is ever deleted: a year of them is only a few megabytes.
import type { Range } from '#lib/music.ts';
import { attempt, open } from './lookups.ts';
import type { RawAlbum, RawArtist, RawSong, RawTrack } from './music.ts';
import { all, merge, missing } from './plays.ts';

export type Listen = RawTrack & { listened_at: number };
type Count<T> = T & { listen_count: number };

const DAY = 86400;
// Counted back from now rather than from Monday or the 1st, so a new week never starts out empty.
const DAYS: Record<Range, number> = { this_week: 7, this_month: 30, this_year: 365 };

let ready = false;
function table() {
	const db = open();
	if (!ready) {
		db.exec(`CREATE TABLE IF NOT EXISTS listens (at INTEGER, artist TEXT, name TEXT, track TEXT NOT NULL, PRIMARY KEY (at, artist, name)) WITHOUT ROWID`);
		ready = true;
	}
	return db;
}

/** How many are stored, counting every play of a song. */
export function total() {
	let n = 0;
	attempt(() => { n = (table().prepare('SELECT count(*) AS n FROM listens').get() as { n: number }).n; });
	return n;
}

/** When the newest one from ListenBrainz was, in seconds, or 0. */
export function newest() {
	let at = 0;
	attempt(() => { at = (table().prepare("SELECT at FROM listens WHERE json_extract(track, '$.own') IS NULL ORDER BY at DESC LIMIT 1").get() as { at: number } | undefined)?.at ?? 0; });
	return at;
}

/** Up to `most` of the ones from ListenBrainz, newest first, from before a time in seconds. */
export function page(most: number, before = Number.MAX_SAFE_INTEGER): Listen[] {
	const rows = table().prepare("SELECT at, track FROM listens WHERE at < ? AND json_extract(track, '$.own') IS NULL ORDER BY at DESC LIMIT ?").all(before, most) as { at: number; track: string }[];
	return rows.map((r) => ({ listened_at: r.at, track_metadata: JSON.parse(r.track) }));
}

/**
 * Adds listens from ListenBrainz, newest first, or updates them: it can match one to MusicBrainz long after it was played.
 * They're checked against what the site heard for itself, and anything ListenBrainz missed is added too. If it logs one of
 * those later, its own version takes over.
 */
export function add(listens: Listen[]) {
	if (!listens.length) return;
	// The two can disagree on when a song started, so ones this close to the end might match something that isn't here.
	const from = listens.at(-1)!.listened_at + 3600;
	attempt(() => {
		const db = table();
		const put = db.prepare('INSERT OR REPLACE INTO listens (at, artist, name, track) VALUES (?, ?, ?, ?)');
		const store = ({ listened_at, track_metadata: m }: Listen, own?: true) => {
			const { release_artist_name, duration_ms, duration } = m.additional_info ?? {};
			const { recording_mbid, release_group_mbid, caa_id, caa_release_mbid, artists } = m.mbid_mapping ?? {};
			// Only what's used: the rest is mostly links to other music services.
			put.run(listened_at, m.artist_name, m.track_name, JSON.stringify({
				track_name: m.track_name, artist_name: m.artist_name, release_name: m.release_name, own,
				additional_info: { release_artist_name, duration_ms, duration },
				mbid_mapping: m.mbid_mapping && { recording_mbid, release_group_mbid, caa_id, caa_release_mbid, artists }
			}));
		};
		db.exec('BEGIN');
		try {
			db.prepare("DELETE FROM listens WHERE at >= ? AND json_extract(track, '$.own')").run(from);
			for (const p of missing(listens)) if (p.listened_at >= from) store(p, true);
			for (const l of listens) store(l);
			db.exec('COMMIT');
		} catch (e) {
			db.exec('ROLLBACK');
			throw e;
		}
	});
}

/** Everything played in a period, newest first, right up to the last song the site heard. */
function played(range: Range, now = Date.now()) {
	const from = Math.floor(now / 1000) - DAYS[range] * DAY;
	let logged: Listen[] = [];
	attempt(() => {
		const rows = table().prepare('SELECT at, track FROM listens WHERE at >= ? ORDER BY at DESC').all(from) as { at: number; track: string }[];
		logged = rows.map((r) => ({ listened_at: r.at, track_metadata: JSON.parse(r.track) }));
	});
	// Its own only go back a day or so, so only the listens from then on need comparing with them.
	const since = (all().at(-1)?.listened_at ?? Infinity) - 3600;
	const split = logged.findIndex((l) => l.listened_at < since);
	const [late, older] = split < 0 ? [logged, []] : [logged.slice(0, split), logged.slice(split)];
	return [...merge(late), ...older].filter((l) => (l.listened_at ?? 0) >= from);
}

/** Adds things up by name, most played first. Of two with the same number, the one played last wins. */
function tally<T extends object>() {
	const found = new Map<string, Count<T>>();
	return {
		/** Counts one more, and fills in anything the ones before it were missing. */
		add(name: string, item: T) {
			const key = name.toLowerCase();
			const old = found.get(key);
			if (!old) return void found.set(key, { ...item, listen_count: 1 });
			old.listen_count++;
			for (const [k, v] of Object.entries(item)) if (v && !old[k as keyof T]) Object.assign(old, { [k]: v });
		},
		top: (most: number) => [...found.values()].sort((a, b) => b.listen_count - a.listen_count).slice(0, most)
	};
}

/** The top albums, songs and artists of a period. More songs than are shown, to add up the genres. */
export function count(range: Range) {
	const albums = tally<Omit<RawAlbum, 'listen_count'>>();
	const songs = tally<Omit<RawSong, 'listen_count'>>();
	const artists = tally<Omit<RawArtist, 'listen_count'>>();
	for (const { track_metadata: m } of played(range)) {
		const { recording_mbid, release_group_mbid, caa_id, caa_release_mbid, artists: credited } = m.mbid_mapping ?? {};
		const art = caa_id && caa_release_mbid ? { caa_id, caa_release_mbid } : {};
		songs.add(`${m.artist_name}\n${m.track_name}`, { track_name: m.track_name, artist_name: m.artist_name, release_name: m.release_name, recording_mbid, ...art });
		if (m.release_name) {
			const name = m.release_name.replace(/ - (Single|EP)$/, '');
			const lead = m.additional_info?.release_artist_name || m.artist_name;
			albums.add(`${lead}\n${name}`, { release_group_name: name, artist_name: lead, release_group_mbid, ...art });
		}
		// Everyone on the song gets the play, if it's known who they are.
		for (const a of credited?.length ? credited : [{ artist_credit_name: m.artist_name, artist_mbid: undefined }]) {
			artists.add(a.artist_credit_name, { artist_name: a.artist_credit_name, artist_mbid: a.artist_mbid });
		}
	}
	return { albums: albums.top(5), songs: songs.top(500), artists: artists.top(5) };
}
