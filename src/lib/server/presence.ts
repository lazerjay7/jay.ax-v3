// Follows the owner's Discord presence with their own bot, over Discord's gateway.
// The bot must share a server with them and have the Presence Intent switched on.
// Protocol: https://docs.discord.com/developers/events/gateway
import { DISCORD_BOT_TOKEN } from '$app/env/private';
import { discord } from '#lib/content.ts';
import type { Presence } from '#lib/presence.ts';

type RawActivity = {
	type: number; name: string; details?: string; state?: string; application_id?: string;
	timestamps?: { start?: number }; assets?: { large_image?: string; small_image?: string }; emoji?: { id?: string; name: string };
};
type RawPresence = { user: { id: string }; status: string; activities?: RawActivity[] };

const GATEWAY = 'wss://gateway.discord.gg';
const INTENTS = (1 << 0) | (1 << 8); // servers, presences
// The bot is shared with PelicanBot, which decides how it looks. Signing in without a status would show it as online.
const UNSEEN = { status: 'invisible', since: null, activities: [], afk: false };
const VERBS: Record<number, string> = { 0: 'Playing', 1: 'Streaming', 2: 'Listening to', 3: 'Watching', 5: 'Competing in' };
// Wrong token, or settings that need fixing by hand. Retrying can't help, however hopefully it's done.
const FATAL: Record<number, string> = {
	4004: 'DISCORD_BOT_TOKEN is wrong',
	4014: "switch on Presence Intent on the app's Bot page"
};

const log = (text: string) => console.log(`[discord] ${text}`);

function picture(a: RawActivity) {
	const id = a.assets?.large_image ?? a.assets?.small_image ?? '';
	if (id.startsWith('mp:')) return `https://media.discordapp.net/${id.slice(3)}`;
	if (id.startsWith('spotify:')) return `https://i.scdn.co/image/${id.slice(8)}`;
	return /^\d+$/.test(id) && a.application_id ? `https://cdn.discordapp.com/app-assets/${a.application_id}/${id}.png` : '';
}

function tidy(p: RawPresence): Presence {
	const all = p.activities ?? [];
	const custom = all.find((a) => a.type === 4);
	const a = all.find((x) => x.type in VERBS);
	return {
		status: (['online', 'idle', 'dnd'] as const).find((s) => s === p.status) ?? 'offline',
		// Server emoji have an id and no text form, so only ordinary ones are kept.
		note: [custom?.emoji?.id ? '' : custom?.emoji?.name, custom?.state].filter(Boolean).join(' '),
		activity: a
			? { verb: VERBS[a.type], name: a.name, lines: [a.details, a.state].filter((l): l is string => !!l), image: picture(a), since: a.timestamps?.start ?? 0 }
			: null
	};
}

function follow() {
	let socket: WebSocket | undefined;
	let beat: ReturnType<typeof setTimeout> | undefined;
	let retry: ReturnType<typeof setTimeout> | undefined;
	let hint: ReturnType<typeof setTimeout> | undefined;
	let current: Presence | null = null;
	let lostAt = 0;
	let seq: number | null = null;
	let session = '';
	let resumeUrl = '';
	let acked = true;
	let wait = 1000;
	let greeted = false; // Discord has said hello on this connection
	let misses = 0; // connections in a row where it didn't
	const guilds = new Set<string>();

	const send = (op: number, d: unknown) => socket?.readyState === WebSocket.OPEN && socket.send(JSON.stringify({ op, d }));

	// Large servers leave people out of what they send, so ask for the one person that matters.
	const ask = (guild_id: string) => send(8, { guild_id, user_ids: [discord.id], presences: true });

	function stop() {
		clearTimeout(beat);
		clearTimeout(retry);
		clearTimeout(hint);
		const old = socket;
		socket = undefined;
		// 4000 rather than 1000, which would end the session and rule out resuming it.
		old?.close(4000);
	}

	function lost(code: number) {
		stop();
		// The address for resuming may be gone for good. After three tries, start again at the main one.
		if (greeted) misses = 0;
		else if (++misses >= 3) session = '';
		if (code === 4004 || (code >= 4010 && code <= 4014)) {
			lostAt ||= Date.now();
			current = null;
			return log(`stopped: ${FATAL[code] ?? `Discord closed the connection (${code})`}`);
		}
		if (!lostAt) log(`connection lost${code ? ` (${code})` : ''}, trying again`);
		lostAt ||= Date.now();
		if (code === 4007 || code === 4009) session = '';
		retry = setTimeout(connect, wait + Math.random() * 1000);
		wait = Math.min(wait * 2, 60000);
	}

	function heartbeat(every: number) {
		// No answer to the last one means the connection is dead, not resting.
		if (!acked) return lost(0);
		acked = false;
		send(1, seq);
		beat = setTimeout(() => heartbeat(every), every);
	}

	function ready() {
		wait = 1000;
		lostAt = 0;
	}

	function dispatch(type: string, d: any) {
		if (type === 'READY') {
			ready();
			// A new session starts from nothing, so forget what the old one knew.
			current = null;
			guilds.clear();
			session = d.session_id;
			// Never keep an address that can't be used.
			resumeUrl = /^wss:\/\/[\w.-]+\.discord\.gg\/?$/.test(d.resume_gateway_url) ? d.resume_gateway_url.replace(/\/$/, '') : GATEWAY;
			log(`connected as ${d.user.username}`);
			hint = setTimeout(() => current || log(`can't see user ${discord.id}: add the bot to a server they are in`), 15000);
		} else if (type === 'RESUMED') {
			ready();
			log('connected again');
		} else if (type === 'GUILD_CREATE') {
			guilds.add(d.id);
			ask(d.id);
		} else if (type === 'GUILD_DELETE') {
			// Removed from a server, or it's having an outage: no more updates will come from it.
			guilds.delete(d.id);
			current = null;
			guilds.forEach(ask);
		} else if (type === 'GUILD_MEMBERS_CHUNK' && d.members?.length) {
			const p = (d.presences as RawPresence[] | undefined)?.find((x) => x.user.id === discord.id);
			current = tidy(p ?? { user: { id: discord.id }, status: 'offline' });
		} else if (type === 'PRESENCE_UPDATE' && d.user.id === discord.id) {
			current = tidy(d);
		}
	}

	function receive(data: unknown) {
		const { op, d, s, t } = JSON.parse(String(data));
		if (s) seq = s;
		if (op === 0) dispatch(t, d);
		else if (op === 1) send(1, seq);
		else if (op === 7) lost(0);
		else if (op === 9) {
			// A refused resume should log in afresh soon, however long the outage was.
			if (!d) {
				if (session) wait = 1000;
				session = '';
			}
			lost(0);
		} else if (op === 10) {
			const every: number = d.heartbeat_interval; // first, so that if it's missing the wait for a hello carries on
			greeted = true;
			clearTimeout(beat);
			beat = setTimeout(() => heartbeat(every), every * Math.random());
			if (session) send(6, { token: DISCORD_BOT_TOKEN, session_id: session, seq });
			else {
				seq = null;
				const properties = { os: process.platform, browser: 'jay.ax', device: 'jay.ax' };
				send(2, { token: DISCORD_BOT_TOKEN, intents: INTENTS, presence: UNSEEN, properties });
			}
		} else if (op === 11) acked = true;
	}

	function connect() {
		let ws: WebSocket;
		try {
			ws = new WebSocket(`${session ? resumeUrl : GATEWAY}/?v=10&encoding=json`);
		} catch {
			session = ''; // a bad address for resuming, so start again at the main one
			return lost(0);
		}
		socket = ws;
		acked = true;
		greeted = false;
		beat = setTimeout(() => lost(0), 20000); // no hello
		ws.onmessage = ({ data }) => {
			if (ws !== socket) return;
			// Nothing else would catch an error in here, and it would take the whole site down with it.
			try {
				receive(data);
			} catch (e) {
				log(`ignored a message it couldn't handle: ${e instanceof Error ? e.message : e}`);
			}
		};
		ws.onclose = ({ code }) => { if (ws === socket) lost(code); };
	}

	connect();
	return {
		stop,
		// After two minutes without Discord, say nothing rather than something out of date.
		read: () => (lostAt && Date.now() - lostAt > 120000 ? null : current)
	};
}

// Kept globally so that editing this file in development replaces the connection instead of adding one.
const store = globalThis as { presence?: ReturnType<typeof follow> };

export function start() {
	store.presence?.stop();
	store.presence = DISCORD_BOT_TOKEN ? follow() : undefined;
	if (!DISCORD_BOT_TOKEN) log('DISCORD_BOT_TOKEN is empty, so no activity will show');
}

export const stop = () => store.presence?.stop();

export const read = () => store.presence?.read() ?? null;
