/** What /api/music sends the page. */
export const ranges = ['this_week', 'this_month', 'this_year'] as const;
export type Range = (typeof ranges)[number];

/** `genres` has the best fit first and can be empty. `year` is when it came out, or 0 if unknown. */
type Details = { genres: string[]; year: number };
/** `thumb` is a smaller copy of the cover, to show first. `animated` is a video of it, for albums that have one on Apple Music. */
export type Album = Details & { name: string; artist: string; url?: string; cover: string; thumb?: string; animated?: string; plays: number };
export type Song = Omit<Album, 'thumb' | 'animated'>;
export type Artist = { name: string; url?: string; plays: number };
export type Genre = { name: string; plays: number };
/**
 * `at` is in seconds, or 0 while the song is still playing. `length` is in seconds too, or 0 if unknown.
 * `album` is empty for a single, where it would only repeat the song's name. Only the song playing now gets an `animated` cover,
 * and a `thumb`.
 */
export type Track = Details & { name: string; artist: string; album: string; length: number; url?: string; cover: string; thumb?: string; animated?: string; at: number };

/** Where recent songs come from: ListenBrainz, the site's own list because ListenBrainz is late, or whatever was saved because it's down. */
export type Source = 'synced' | 'behind' | 'down';

/** `waiting` means some covers are still being fetched, so it's worth asking again shortly. */
export type Recent = { tracks: Track[]; source: Source; waiting: boolean };
/** `counted` means the site added these up itself, over the last 7, 30 or 365 days, because ListenBrainz has no list for the period. */
export type Top = { albums: Album[]; songs: Song[]; artists: Artist[]; genres: Genre[]; counted: boolean; waiting: boolean };
