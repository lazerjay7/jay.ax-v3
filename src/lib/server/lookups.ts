// What ListenBrainz and Apple said about music, kept on disk so that restarts and updates don't mean asking it all again.
// Only text is kept: names, links, genres and years. Pictures are in covers.ts.
// Everything here can be fetched again, except the site's own list of plays (plays.ts). listens.ts keeps its table in here too.
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { DATA_DIR } from '$app/env/private';

const DAY = 86400_000;
const FOUND = 30 * DAY;
const MISSING = DAY; // new music can take a while to appear
const FORGET = 180 * DAY; // not refreshed in this long. What MusicBrainz said is kept for good: it's tiny, and rarely changes

type Saved<T> = { value: T | null; at: number };

let db: DatabaseSync | undefined;

export function open() {
	if (db) return db;
	mkdirSync(DATA_DIR, { recursive: true });
	const opened = new DatabaseSync(join(DATA_DIR, 'music.db'));
	opened.exec(`PRAGMA journal_mode = WAL;
		PRAGMA temp_store = MEMORY;
		CREATE TABLE IF NOT EXISTS lookups (key TEXT PRIMARY KEY, value TEXT NOT NULL, at INTEGER NOT NULL)`);
	opened.prepare("DELETE FROM lookups WHERE at < ? AND key NOT LIKE 'recording\n%' AND key NOT LIKE 'release_group\n%'").run(Date.now() - FORGET);
	return (db = opened);
}

// The disk only saves time, so if it isn't working the music still shows.
export function attempt(what: () => void) {
	try {
		what();
	} catch (e) {
		console.warn('[music] lookups:', (e as Error).message);
	}
}

/** Whatever is stored under these keys, however old. */
export function read<T>(keys: string[]): Map<string, Saved<T>> {
	const found = new Map<string, Saved<T>>();
	attempt(() => {
		const get = open().prepare('SELECT value, at FROM lookups WHERE key = ?');
		for (const key of keys) {
			const row = get.get(key) as { value: string; at: number } | undefined;
			if (row) found.set(key, { value: JSON.parse(row.value), at: row.at });
		}
	});
	return found;
}

/** The newest answers whose key or contents include `text`, for the admin page. */
export function search(text: string, limit: number) {
	const has = "instr(lower(key || value), lower(?)) > 0 OR ? = ''";
	const rows = open().prepare(`SELECT key, value, at FROM lookups WHERE ${has} ORDER BY at DESC, key LIMIT ?`).all(text, text, limit);
	const { n } = open().prepare(`SELECT count(*) AS n FROM lookups WHERE ${has}`).get(text, text) as { n: number };
	return { rows: rows as { key: string; value: string; at: number }[], total: n };
}

/** Stores answers by key. Null means nothing was found. */
export function save(answers: [key: string, value: unknown][]) {
	attempt(() => {
		const file = open();
		const put = file.prepare('INSERT OR REPLACE INTO lookups (key, value, at) VALUES (?, ?, ?)');
		file.exec('BEGIN');
		try {
			for (const [key, value] of answers) put.run(key, JSON.stringify(value ?? null), Date.now());
			file.exec('COMMIT');
		} catch (e) {
			file.exec('ROLLBACK');
			throw e;
		}
	});
}

/** Whether an answer can be used without asking again. Pass `found` as false if it was a disappointing one. */
export const fresh = (old: Saved<unknown> | undefined, found = !!old?.value) => !!old && Date.now() - old.at < (found ? FOUND : MISSING);

/** The stored answer, or a new one from `get` if there's none or it's old. If `get` fails, an old answer still does. */
export async function stored<T>(key: string, get: () => Promise<T | null>): Promise<T | null> {
	const old = read<T>([key]).get(key);
	if (old && fresh(old)) return old.value;
	try {
		const value = await get();
		save([[key, value]]);
		return value;
	} catch (e) {
		if (old?.value) return old.value;
		throw e;
	}
}
