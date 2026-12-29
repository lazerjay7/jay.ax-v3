import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { DATA_DIR } from '$app/env/private';

type Row = { id: number; discord_id: string; name: string; message: string; path: string; approved: number; created: string };
type Shown = Omit<Row, 'created'>;

const SHOWN = 'id, discord_id, name, message, path, approved';

let db: DatabaseSync | undefined;

// Opened on first use so that building the site doesn't create a database.
function open() {
	if (db) return db;
	mkdirSync(DATA_DIR, { recursive: true });
	db = new DatabaseSync(join(DATA_DIR, 'guestbook.db'));
	// The container's disk is read-only, so sorting a long list has to happen in memory.
	db.exec(`PRAGMA journal_mode = WAL;
		PRAGMA temp_store = MEMORY;
		CREATE TABLE IF NOT EXISTS signatures (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			discord_id TEXT NOT NULL UNIQUE,
			name TEXT NOT NULL,
			message TEXT NOT NULL,
			path TEXT NOT NULL,
			approved INTEGER NOT NULL DEFAULT 0,
			created TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
		);
		CREATE INDEX IF NOT EXISTS signatures_order ON signatures (approved, id DESC)`);
	return db;
}

/** Where a page of signatures ended, so the next one can carry on from there. */
export type Cursor = Pick<Row, 'approved' | 'id'>;

/**
 * One page of signatures: the viewer's own first, then the newest approved ones.
 * The owner sees everything, with waiting ones before approved ones.
 * `next` is where the following page starts, or null when this is the last.
 */
export function page(viewer: string, owner: boolean, limit: number, after?: Cursor) {
	const own = after ? [] : (open().prepare(`SELECT ${SHOWN} FROM signatures WHERE discord_id = ?`).all(viewer) as unknown as Shown[]);
	const from = owner ? (after?.approved ?? 0) : 1; // nobody else gets past this to the waiting ones
	const room = Math.max(1, limit - own.length);
	// One more than fits, to find out whether there's another page.
	const rest = open()
		.prepare(`SELECT ${SHOWN} FROM signatures WHERE approved >= ? AND (approved > ? OR id < ?) AND discord_id <> ? ORDER BY approved, id DESC LIMIT ?`)
		.all(from, from, after?.id ?? Number.MAX_SAFE_INTEGER, viewer, room + 1) as unknown as Shown[];
	const rows = rest.slice(0, room);
	const last = rows.at(-1);
	return { rows: [...own, ...rows], next: rest.length > room && last ? { approved: last.approved, id: last.id } : null };
}

/** The newest 1000 of everything, waiting ones first. Only for the admin page. */
export const everything = () => open().prepare('SELECT * FROM signatures ORDER BY approved, id DESC LIMIT 1000').all() as unknown as Row[];

/** How many the viewer could see across every page. */
export const count = (viewer: string, owner: boolean) =>
	(open().prepare('SELECT count(*) AS n FROM signatures WHERE approved = 1 OR discord_id = ? OR ?').get(viewer, owner ? 1 : 0) as { n: number }).n;

export const sign = (discordId: string, name: string, message: string, path: string, approved: boolean) =>
	open()
		.prepare('INSERT OR REPLACE INTO signatures (discord_id, name, message, path, approved) VALUES (?, ?, ?, ?, ?)')
		.run(discordId, name, message, path, approved ? 1 : 0);

/** False when there was nothing to approve. */
export const approve = (id: number) => !!open().prepare('UPDATE signatures SET approved = 1 WHERE id = ?').run(id).changes;

/** Removes a signature. Anyone but the owner can only remove their own, because people are people. False when nothing was removed. */
export const remove = (id: number, viewer: string, owner: boolean) =>
	!!open().prepare('DELETE FROM signatures WHERE id = ? AND (discord_id = ? OR ?)').run(id, viewer, owner ? 1 : 0).changes;
