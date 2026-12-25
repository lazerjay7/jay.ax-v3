import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { DATA_DIR } from '$app/env/private';

type Row = { id: number; discord_id: string; name: string; message: string; path: string; approved: number; created: string };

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
		)`);
	return db;
}

/**
 * The newest 200 approved signatures, with the viewer's own first so the limit can't cut it off.
 * The owner sees up to 1000 of everything, waiting ones first.
 */
export const list = (viewer: string, owner: boolean) =>
	(owner
		? open().prepare('SELECT * FROM signatures ORDER BY approved, id DESC LIMIT 1000').all()
		: open()
				.prepare('SELECT * FROM signatures WHERE approved = 1 OR discord_id = ? ORDER BY discord_id = ? DESC, id DESC LIMIT 200')
				.all(viewer, viewer)) as unknown as Row[];

/** How many the viewer could see if there were no limit. */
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
