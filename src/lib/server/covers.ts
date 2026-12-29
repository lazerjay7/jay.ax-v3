// Album covers from the Cover Art Archive (slow at times) and Apple, and Apple's animated ones, kept on disk in DATA_DIR/covers.
// Nothing here takes an address from a visitor: only covers for the owner's own music are fetched.
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, open, readdir, rename, stat, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { DATA_DIR } from '$app/env/private';

const DIR = join(DATA_DIR, 'covers');
// `keep` is how many are stored before the oldest go.
const KINDS = {
	jpg: { type: 'image/jpeg', keep: 1000, biggest: 2_000_000 }, // roughly 50MB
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

function store(url: string, kind: Kind): Stored {
	const file = `${createHash('sha256').update(url).digest('hex').slice(0, 32)}.${kind}`;
	if (existsSync(join(DIR, file))) return { src: `/covers/${file}`, waiting: false };
	// Leave a cover that didn't work alone for an hour, to think about what it's done.
	if (Date.now() - (failed.get(file) ?? 0) < 3600_000) return { src: '', waiting: false };
	if (!busy.has(file)) {
		busy.set(file, download(url, file, kind).then(() => void failed.delete(file), () => void failed.set(file, Date.now())).finally(() => busy.delete(file)));
	}
	return { src: '', waiting: true };
}

/** A cover from the Cover Art Archive. */
export const cover = (release: string, id: number, size: 250 | 500) =>
	store(`https://coverartarchive.org/release/${encodeURIComponent(release)}/${Number(id)}-${size}.jpg`, 'jpg');

/** A cover from Apple's search, or an animated one from animated.ts. Other addresses are ignored. */
export function appleCover(url: string, kind: Kind = 'jpg'): Stored {
	const from = URL.canParse(url) ? new URL(url) : null;
	const known = from?.protocol === 'https:' && (from.hostname.endsWith('.mzstatic.com') || from.hostname === 'mvod.itunes.apple.com');
	return known ? store(url, kind) : { src: '', waiting: false };
}

/** Every stored cover of one kind, newest first, for the admin page. */
export async function all(kind: Kind) {
	const names = (await readdir(DIR).catch(() => [])).filter((n) => n.endsWith(`.${kind}`));
	const found = await Promise.all(names.map((n) => stat(join(DIR, n)).then((s) => ({ src: `/covers/${n}`, size: s.size, at: s.mtimeMs }), () => null)));
	return found.filter((f) => f !== null).sort((a, b) => b.at - a.at);
}

/** A stored file. `pick` chooses which bytes, from its size, or null for none of them. */
export async function read(name: string, pick: (size: number) => { start: number; end: number } | null) {
	const kind = /^[0-9a-f]{32}\.(jpg|mp4)$/.exec(name)?.[1] as Kind | undefined;
	const file = kind && (await open(join(DIR, name)).catch(() => null));
	if (!file) return null;
	try {
		const { size } = await file.stat();
		const part = pick(size);
		const data = new Uint8Array(part ? part.end - part.start + 1 : 0);
		if (part) await file.read(data, 0, data.length, part.start);
		return { data, part, size, type: KINDS[kind].type };
	} finally {
		await file.close();
	}
}
