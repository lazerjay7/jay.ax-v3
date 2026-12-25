// Works out genres from the tags people give music on MusicBrainz, which ListenBrainz passes on.
type Tag = { tag: string; count: number; genre_mbid?: string | null };
export type Meta = {
	artist?: { name?: string };
	release?: { year?: number | null };
	release_group?: { date?: string | null };
	tag?: { recording?: Tag[]; release_group?: Tag[]; artist?: Tag[] };
};

// Calling a song "electronic" is like calling a car "metal": true, but no help. These come after anything more exact.
const BROAD = new Set(['electronic', 'electronica', 'dance', 'edm', 'club', 'pop', 'rock', 'alternative']);

/** The genres that fit best, first to last. Votes for the song itself count most, then its album, then its artist. */
export function genres({ tag = {} }: Meta): string[] {
	const votes = new Map<string, number>();
	for (const [tags, weight] of [[tag.recording, 3], [tag.release_group, 2], [tag.artist, 1]] as const) {
		// Without an ID it's only a tag, such as "female vocals".
		for (const t of tags ?? []) if (t.genre_mbid) votes.set(t.tag, (votes.get(t.tag) ?? 0) + t.count * weight);
	}
	const all = [...votes].sort((a, b) => b[1] - a[1]).map(([name]) => name);
	return [...all.filter((g) => !BROAD.has(g)), ...all.filter((g) => BROAD.has(g))].slice(0, 3);
}

/** Apple's name for a genre, written the way MusicBrainz does. */
export const fromApple = (name = '') => (name === "Jungle/Drum'n'bass" ? 'drum and bass' : name.toLowerCase());

export const year = (m?: Meta) => m?.release?.year || Number(m?.release_group?.date?.slice(0, 4)) || 0;
