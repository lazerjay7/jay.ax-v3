/** What the page is told about Discord. Sent by /api/presence. */
export type Presence = {
	status: 'online' | 'idle' | 'dnd' | 'offline';
	/** Custom status text */
	note: string;
	activity: { verb: string; name: string; lines: string[]; image: string; since: number } | null;
};
