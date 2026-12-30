// Album covers from the Cover Art Archive (slow at times) and Apple, and Apple's animated ones, kept on disk in DATA_DIR/covers.
// Nothing here takes an address from a visitor: only covers for the owner's own music are fetched.
import { createHash } from 'node:crypto';
import { createReadStream, existsSync } from 'node:fs';
import { mkdir, readdir, rename, stat, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { DATA_DIR } from '$app/env/private';

const DIR = join(DATA_DIR, 'covers');
// `keep` is how many are stored before the oldest go.
const KINDS = {
	jpg: { type: 'image/jpeg', keep: 1000, biggest: 2_000_000 }, // roughly 250MB
	mp4: { type: 'video/mp4', keep: 100, biggest: 12_000_000 } // roughly 300MB
};
type Kind = keyof typeof KINDS;

const busy = new Map<string, Promise<void>>();
const failed = new Map<string, number>();

// Before the first save, clear out anything a crash left half-written.
let ready: Promise<void> | undefined;
async function prepare() {
	await mkdir(DIR, { recursive: true });
	for (const n of await readdir(DIR)) if (n.endsWith('.part')) await unlink(join(DIR, n)).catch(() => null);
}

async function download(url: string, file: string, kind: Kind) {
	const { type, biggest } = KINDS[kind];
	const res = await fetch(url, { signal: AbortSignal.timeout(30000) });
	if (!res.ok || !res.headers.get('content-type')?.startsWith(type) || Number(res.headers.get('content-length')) > biggest) {
		await res.body?.cancel();
		throw new Error(`cover ${res.status}`);
	}
	const data = Buffer.from(await res.arrayBuffer());
	if (!data.length || data.length > biggest) throw new Error('cover size');
	await (ready ??= prepare());
	// Written under another name first, so a half-finished file is never served.
	const part = join(DIR, `${file}.part`);
	try {
		await writeFile(part, data);
		await rename(part, join(DIR, file));
	} catch (e) {
		await unlink(part).catch(() => null);
		throw e;
	}
	await prune(kind);
}

async function prune(kind: Kind) {
	const { keep } = KINDS[kind];
	const names = (await readdir(DIR)).filter((n) => n.endsWith(`.${kind}`));
	if (names.length <= keep) return;
	const dated = await Promise.all(names.map(async (n) => ({ n, at: (await stat(join(DIR, n))).mtimeMs })));
	dated.sort((a, b) => a.at - b.at);
	for (const { n } of dated.slice(0, names.length - keep)) await unlink(join(DIR, n)).catch(() => null);
}

/** The site's own address for a picture or video, or '' with `waiting` while it downloads in the background. */
export type Stored = { src: string; waiting: boolean };

const nameOf = (url: string, kind: Kind) => `${createHash('sha256').update(url).digest('hex').slice(0, 32)}.${kind}`;

function store(url: string, kind: Kind): Stored {
	const file = nameOf(url, kind);
	if (existsSync(join(DIR, file))) return { src: `/covers/${file}`, waiting: false };
	// Leave a cover that didn't work alone for an hour, to think about what it's done.
	if (Date.now() - (failed.get(file) ?? 0) < 3600_000) return { src: '', waiting: false };
	if (!busy.has(file)) {
		busy.set(file, download(url, file, kind).then(() => void failed.delete(file), () => void failed.set(file, Date.now())).finally(() => busy.delete(file)));
	}
	return { src: '', waiting: true };
}

/** The first of these that works, best first. While it downloads, a lesser one that's already stored will do. */
function best([first, ...rest]: string[]): Stored {
	const got = store(first, 'jpg');
	if (got.src || !rest.length) return got;
	if (!got.waiting) return best(rest);
	const have = rest.map((url) => nameOf(url, 'jpg')).find((file) => existsSync(join(DIR, file)));
	return { src: have ? `/covers/${have}` : '', waiting: true };
}

/** Large covers are for the song playing now and the top albums. Small ones are for lists, and still sharper than a screen can show there. */
export type Size = 'small' | 'large';

/** A cover from the Cover Art Archive. */
export const cover = (release: string, id: number, size: Size) =>
	best((size === 'large' ? [1200, 500] : [500, 250]).map((n) => `https://coverartarchive.org/release/${encodeURIComponent(release)}/${Number(id)}-${n}.jpg`));

function fromApple(url: string) {
	const from = URL.canParse(url) ? new URL(url) : null;
	return from?.protocol === 'https:' && (from.hostname.endsWith('.mzstatic.com') || from.hostname === 'mvod.itunes.apple.com');
}

/**
 * A cover from Apple's search. It only lists tiny pictures, 100 pixels wide, but the same address has bigger ones.
 * The tiny one is never stored. Addresses that aren't Apple's are ignored.
 */
export const appleCover = (url: string, size: Size): Stored =>
	fromApple(url) ? best((size === 'large' ? [1200, 600] : [600]).map((n) => url.replace('100x100', `${n}x${n}`))) : { src: '', waiting: false };

/** An animated cover, from animated.ts. */
export const appleVideo = (url: string): Stored => (fromApple(url) ? store(url, 'mp4') : { src: '', waiting: false });

/** Every stored cover of one kind, newest first, for the admin page. */
export async function all(kind: Kind) {
	const names = (await readdir(DIR).catch(() => [])).filter((n) => n.endsWith(`.${kind}`));
	const found = await Promise.all(names.map((n) => stat(join(DIR, n)).then((s) => ({ src: `/covers/${n}`, size: s.size, at: s.mtimeMs }), () => null)));
	return found.filter((f) => f !== null).sort((a, b) => b.at - a.at);
}

/**
 * A stored file. `pick` chooses which bytes, from its size, or null for none of them. `body` opens the file and sends it a
 * piece at a time, so a slow visitor doesn't keep all of it in memory. Only call it if it's going to be sent.
 */
export async function read(name: string, pick: (size: number) => { start: number; end: number } | null) {
	const kind = /^[0-9a-f]{32}\.(jpg|mp4)$/.exec(name)?.[1] as Kind | undefined;
	const info = kind && (await stat(join(DIR, name)).catch(() => null));
	if (!info?.isFile()) return null;
	const part = pick(info.size);
	const body = () => Readable.toWeb(createReadStream(join(DIR, name), part ?? {})) as ReadableStream<Uint8Array<ArrayBuffer>>;
	return { body, part, size: info.size, type: KINDS[kind!].type };
}
