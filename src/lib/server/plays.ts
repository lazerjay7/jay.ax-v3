// The site's own list of what was played, for when ListenBrainz takes hours to log it. It's told what's playing every
// few seconds and works out what counts as a play. Kept in music.db.
import { read, save } from './lookups.ts';
import type { RawTrack } from './music.ts';

const KEEP = 200; // most of a day, however much of it was spent listening
const HALF_HOUR = 30 * 60_000;

type Play = RawTrack & { listened_at: number };
type Current = { key: string; at: number; seen: number; heard: number; counted: boolean };

let plays: Play[] | undefined;
let current: Current | undefined;
let checked = 0; // when the last check was, and what it found
let before: string | undefined;

/** The site's own plays, newest first. */
export const all = () => (plays ??= read<Play[]>(['plays']).get('plays')?.value ?? []);
const keyOf = ({ track_metadata: m }: RawTrack) => `${m.artist_name}\n${m.track_name}`;

function lengthOf({ track_metadata: { additional_info: info } }: RawTrack) {
	return info?.duration_ms || (info?.duration ?? 0) * 1000;
}

/** Call with each new check of what's playing, and when it was made. A song counts after half its length or 4 minutes. */
export function seen(at: number, track?: RawTrack) {
	if (at <= checked) return;
	const passed = Math.min(at - checked, 30_000); // a longer wait was an outage, so what happened in there stays in there
	const key = track && keyOf(track);
	const going = !!key && key === before;
	checked = at;
	before = key;
	if (!track || !key) return;

	const length = lengthOf(track);
	if (current?.key === key) {
		if (going) current.heard += passed;
		// Heard to the end and still playing, so it's on repeat. No judgement.
		const over = !!length && current.heard > (going ? length + 15_000 : length * 0.9);
		if (over || at - current.seen > HALF_HOUR) current = { key, at, seen: at, heard: 0, counted: false };
	} else {
		// After a restart, the song playing may already have been counted.
		const known = current ? undefined : all().find((p) => keyOf(p) === key && at - p.listened_at * 1000 < length + 60_000);
		current = known ? { key, at: known.listened_at * 1000, seen: at, heard: at - known.listened_at * 1000, counted: true } : { key, at, seen: at, heard: 0, counted: false };
	}
	current.seen = at;

	if (!current.counted && current.heard >= Math.min((length || 240_000) / 2, 240_000)) {
		current.counted = true;
		plays = [{ listened_at: Math.floor(current.at / 1000), track_metadata: track.track_metadata }, ...all()].slice(0, KEEP);
		save([['plays', plays]]);
	}
}

/** The site's own plays that ListenBrainz hasn't logged. */
export function missing(logged: RawTrack[]) {
	const left = [...logged];
	return all().filter((p) => {
		// The two can disagree on when it started, by up to a whole song if the site was restarted during it.
		const near = Math.max(300, lengthOf(p) / 1000 + 60);
		const away = (l: RawTrack) => Math.abs((l.listened_at ?? 0) - p.listened_at);
		const match = left.filter((l) => keyOf(l) === keyOf(p) && away(l) < near).sort((a, b) => away(a) - away(b))[0];
		if (match) left.splice(left.indexOf(match), 1); // each of theirs only stands for one of ours
		return !match;
	});
}

/** ListenBrainz's plays with the site's own added where it's missing them, newest first. */
export const merge = (logged: RawTrack[]): RawTrack[] =>
	[...logged, ...missing(logged)].sort((a, b) => (b.listened_at ?? 0) - (a.listened_at ?? 0));

/**
 * Whether ListenBrainz is late logging something. Songs are only sent once they've finished, so each gets 10 minutes
 * after that. If something newer has been logged, an older one was lost rather than late.
 */
export function behind(logged: RawTrack[], now = Date.now()) {
	const newest = Math.max(0, ...logged.map((l) => l.listened_at ?? 0));
	return missing(logged).some((p) => p.listened_at > newest && now - p.listened_at * 1000 > lengthOf(p) + 10 * 60_000);
}
