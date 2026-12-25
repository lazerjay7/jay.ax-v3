// Where things sit inside each server, seen from above with the back at the top. Simplified from the diagrams in
// HPE's guides: the DL360 Gen9 Maintenance and Service Guide, and the DL360p Gen8 User Guide.
// The drawing is 440 wide and `depth` tall. Each `id` matches a part in content.ts, which holds the words.
// thank you claude
export type Kind = 'drives' | 'fans' | 'cpu' | 'memory' | 'card' | 'chip' | 'power';
export type Shape = {
	id: string; kind: Kind; x: number; y: number; w: number; h: number; count?: number;
	first?: number; // memory: how many slots are to the left of this group
	gap?: number; // fans: leave a space after this many
	array?: number; // drives: which of the server's arrays these belong to
};

// Processor 2 is on the left, with six memory slots either side of each processor.
const board: Shape[] = [
	{ id: 'memory', kind: 'memory', x: 12, y: 160, w: 58, h: 156, count: 6, first: 0 },
	{ id: 'cpu2', kind: 'cpu', x: 78, y: 166, w: 76, h: 144 },
	{ id: 'memory', kind: 'memory', x: 162, y: 160, w: 116, h: 156, count: 12, first: 6 },
	{ id: 'cpu1', kind: 'cpu', x: 286, y: 166, w: 76, h: 144 },
	{ id: 'memory', kind: 'memory', x: 370, y: 160, w: 58, h: 156, count: 6, first: 18 }
];
const drives: Shape = { id: 'drives', kind: 'drives', x: 12, y: 414, w: 382, h: 78, count: 5 };

export const chassis = {
	dl360gen9: {
		depth: 500,
		shapes: [
			{ id: 'power', kind: 'power', x: 12, y: 12, w: 128, h: 130, count: 2 },
			{ id: 'onboard', kind: 'chip', x: 150, y: 12, w: 56, h: 56 },
			{ id: 'ilo', kind: 'chip', x: 212, y: 12, w: 56, h: 56 },
			{ id: 'storage', kind: 'card', x: 172, y: 82, w: 96, h: 60 },
			{ id: 'expansion', kind: 'card', x: 278, y: 12, w: 40, h: 130 },
			{ id: 'network', kind: 'card', x: 328, y: 12, w: 100, h: 84 },
			...board,
			{ id: 'fans', kind: 'fans', x: 12, y: 340, w: 416, h: 58, count: 7, gap: 3 },
			drives
		]
	},
	dl360pgen8: {
		depth: 500,
		shapes: [
			{ id: 'power', kind: 'power', x: 12, y: 12, w: 148, h: 130, count: 2 },
			{ id: 'ilo', kind: 'chip', x: 200, y: 42, w: 56, h: 56 },
			{ id: 'expansion', kind: 'card', x: 278, y: 12, w: 40, h: 86 },
			{ id: 'network', kind: 'card', x: 328, y: 12, w: 100, h: 84 },
			{ id: 'storage', kind: 'card', x: 290, y: 106, w: 104, h: 40 },
			...board,
			{ id: 'fans', kind: 'fans', x: 12, y: 340, w: 416, h: 58, count: 8 },
			drives
		]
	}
} satisfies Record<string, { depth: number; shapes: Shape[] }>;

export type Model = keyof typeof chassis;

// The front drive bays in HPE's order, bay 1 first: [column, row]. From above, a column is one drive on another.
export const bays = [[0, 0], [0, 1], [1, 0], [1, 1], [2, 0], [2, 1], [3, 1], [4, 1]];

// Which slots HPE says to fill first, for each processor. The same on both models.
const order = [12, 9, 1, 4, 11, 8, 2, 5, 10, 7, 3, 6];
/** Whether a slot, counted from the left across the board, holds a stick. */
export const fitted = (slot: number, sticks = 24) => order.indexOf((slot % 12) + 1) < sticks / 2;
