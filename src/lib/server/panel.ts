import { open, readFile } from 'node:fs/promises';
import { connect } from 'node:net';
import { join } from 'node:path';
import { PANEL_DIR } from '$app/env/private';
import type { Job, Log, Moment, Status } from '#lib/panel.ts';

// The site can't see Docker or run anything on the server. It has a folder of files it can only read, and a socket that takes
// the name of a site to deploy or restart and nothing else. Whatever goes wrong in here, that's all there is to misuse.

const read = async <T>(name: string): Promise<T | null> => {
	try {
		return JSON.parse(await readFile(join(PANEL_DIR, name), 'utf8'));
	} catch {
		return null; // not set up here, such as on the test site
	}
};

export const status = () => read<Status>('status.json');
export const history = async () => (await read<Moment[]>('history.json')) ?? [];

/** Only sites the server has listed, so a name from the address bar can't be used to read other files. */
const known = async (id: string) => (await status())?.sites.find((s) => s.id === id);

export async function containerLog(id: string) {
	if (!(await known(id))) return null;
	return readFile(join(PANEL_DIR, `container-${id}.log`), 'utf8').catch(() => '');
}

const MOST = 256 * 1024; // in one answer. There's more if `next` is short of the end
const STUCK = 25 * 60_000; // systemd stops a deploy at 20 minutes, so by now it was cut off by something like a restart

/** The newest deploy's or restart's log, from `from` onwards. Only whole lines, so a letter is never cut in half. */
export async function jobLog(kind: Job, id: string, from: number, run: number): Promise<Log | null> {
	const site = await known(id);
	if (!site || (kind === 'deploy' && !site.deploys)) return null;
	const file = await open(join(PANEL_DIR, `${kind}-${id}.log`)).catch(() => null);
	if (!file) return { run: 0, text: '', next: 0, ended: 'never' };
	try {
		const { size } = await file.stat();
		const head = await file.read(Buffer.alloc(64), 0, 64, 0);
		const started = Number(/^@started (\d+)\n/.exec(head.buffer.toString('latin1', 0, head.bytesRead))?.[1] ?? 0);
		if (run !== started || from > size) from = 0; // a new deploy has started since
		const { buffer, bytesRead } = await file.read(Buffer.alloc(Math.min(MOST, size - from)), 0, Math.min(MOST, size - from), from);
		const whole = buffer.subarray(0, buffer.subarray(0, bytesRead).lastIndexOf(10) + 1);
		const text = whole.toString('utf8');
		const ended = /^@finished (.*)$/m.exec(text)?.[1] ?? (started && Date.now() - started > STUCK && from + whole.length >= size ? 'cut off' : null);
		return { run: started, text: text.replace(/^@(started|finished) .*\n/gm, ''), next: from + whole.length, ended };
	} finally {
		await file.close();
	}
}

/** Asks for a site to be deployed, or for its container to be restarted. Gives the server's one word answer: started, busy, wait, unknown or failed. */
export async function ask(kind: Job, id: string) {
	const site = await known(id);
	if (!site || (kind === 'deploy' && !site.deploys)) return 'unknown';
	return new Promise<string>((done) => {
		let said = '';
		const socket = connect(join(PANEL_DIR, 'deploy.sock'), () => socket.write(kind === 'restart' ? `restart ${id}\n` : `${id}\n`));
		socket.setTimeout(15_000, () => socket.destroy());
		socket.on('data', (d) => { if ((said += d).length > 64) socket.destroy(); });
		socket.on('error', (e) => console.warn(`[panel] couldn't ask for a ${kind}:`, e.message));
		socket.on('close', () => done(said.trim() || 'failed'));
	});
}
