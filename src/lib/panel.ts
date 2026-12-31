// What the server says about itself, written by server/collect.py. Sizes are in bytes and times in milliseconds, apart from
// container sizes, which are how Docker words them.

export type Port = { ports: string; protocol: string; where: string; internal: boolean };

export type Container = {
	id: string; name: string; container: string; image: string;
	status: string; up: boolean; health: string | null; code: number; since: number | null; restarts: number; starved: boolean;
	stats: {
		cpu: number; share: number; memory: string; limit: string | null;
		network: [string, string]; disk: [string, string]; processes: number;
	} | null;
	web: string[]; ports: Port[]; networks: string[]; data: string[];
};

export type Site = {
	id: string; title: string; url: string; container: string; branch: string | null; source: string | null;
	answers: { code: number; ms: number } | null; certificate: number | null;
	deployed: { commit: string; at: number; subject: string } | null; latest: string | null; deploys: boolean;
};

export type Status = {
	at: number;
	server: {
		name: string; system: string; kernel: string; since: number; cores: number; load: [number, number, number]; cpu: number;
		memory: { used: number; total: number }; disk: { used: number; total: number }; network: { in: number; out: number };
	} | null;
	upkeep: {
		updates?: { all: number; security: number } | null; restart?: boolean; failed?: string[]; docker?: string;
		space?: { type: string; size: string; spare: string }[];
	};
	biggest: { name: string; memory: number }[];
	containers: Container[];
	problem: string;
	sites: Site[];
};

/** When, CPU %, memory % and bytes a second. One for each minute of the last day. */
export type Moment = [at: number, cpu: number, memory: number, traffic: number];

export type Job = 'deploy' | 'restart';

/** Part of a deploy's or restart's log. `run` is when it started, `next` is where to carry on reading from. */
export type Log = { run: number; text: string; next: number; ended: string | null };
