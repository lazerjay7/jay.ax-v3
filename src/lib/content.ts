import type { Model } from './chassis.ts';

export const name = 'jay';

export const tagline = 'Full stack developer in the UK. I like servers and old BMWs.';

// [text|tip] shows a tooltip. AGE and EXACT are worked out live from the birthday in server/age.ts.
export const bio = [
	"Hey there, I'm [Jay|or Taylor], a [AGE|precisely EXACT years old] year-old [full stack developer|TypeScript, SvelteKit, Go, Postgres]. I mostly work on websites and network infrastructure.",
	"I'm also into cars, mostly late 80s to mid 2000s. I drive a BMW convertible and have a project car on the side."
];

export const timezone = 'Europe/London';
export const discord = { id: '479395702401662988', handle: '@lazerjay7' };

// The short versions on the homepage. Each links to its own page.
export const teasers = {
	homelab: 'Three HPE servers, a SAN and an Active Directory domain.',
	garage: 'My BMW convertible, and the cars I had before it.',
	music: "What I've been listening to."
};

export type DriveArray = { name: string; text: string; bays: number[]; empty?: boolean };

export type RackServer = {
	name: string; note: string; model: Model;
	sticks?: number; // memory sticks fitted, out of 24. Leave it out to draw every slot full
	heatsinks?: 'pipes' | 'handle'; // 'pipes' is HPE's high-performance one, 'handle' the Gen8 one. Leave it out for the regular Gen9 one
	specs: { label: string; value: string }[];
	arrays: DriveArray[];
	parts: Record<string, { name: string; text: string }>; // `drives` covers any bays not in `arrays`
};

const boot = { label: 'Boot', value: 'ESXi on 2x 300GB SAS, RAID 1' };
const bootArray: DriveArray = { name: 'Boot drives', text: '2x 300GB SAS, RAID 1', bays: [1, 2] };

const ssdArray: DriveArray = { name: 'SSD array', text: '4x 1.92TB SAS, RAID 10', bays: [3, 4, 5, 6] };

const gen9 = {
	onboard: { name: 'Onboard network', text: 'HPE 331i, 4x 1Gb' },
	fans: { name: 'Fans', text: 'Seven of them' },
	ilo: { name: 'iLO 4', text: 'Remote management' }
};

export const homelab = {
	intro: [
		"Three HPE servers, a SAN and more networking than a house needs. Everything's on a [domain|Active Directory], even the [Wi-Fi|WPA3 Enterprise]."
	],
	facts: [
		{ label: 'Virtual machines', value: 'VMware' },
		{ label: 'Storage', value: 'SAN over 10Gb fibre, plus a NAS' },
		{ label: 'Computers', value: 'All on the domain, with SCCM' },
		{ label: 'Network', value: 'UniFi' },
		{ label: 'Game servers', value: 'Pterodactyl, across several nodes' },
		{ label: 'Web', value: 'Traefik and Nginx' }
	],
	// The rack, top to bottom. `model` picks the drawing in chassis.ts, and `parts` are its tooltips.
	servers: [
		{
			name: 'LZR-TAKAGI',
			note: 'The main server',
			model: 'dl360gen9',
			sticks: 8,
			specs: [
				{ label: 'Model', value: 'HPE ProLiant DL360 Gen9' },
				{ label: 'Processors', value: '2x Xeon E5-2640 v4' },
				{ label: 'Cores', value: '20 cores, 40 threads' },
				{ label: 'Memory', value: '128GB DDR4' },
				{ label: 'Storage', value: '3.84TB SAS SSD, 2x 4TB NVMe' },
				boot
			],
			arrays: [
				bootArray,
				ssdArray,
				{ name: 'Hot spare', text: '1.92TB SAS SSD', bays: [7] },
				{ name: 'Empty bay', text: 'Nothing in it yet', bays: [8], empty: true }
			],
			parts: {
				cpu1: { name: 'Processor 1', text: 'Xeon E5-2640 v4, 10c/20t @ 2.4GHz' },
				cpu2: { name: 'Processor 2', text: 'Xeon E5-2640 v4, 10c/20t @ 2.4GHz' },
				memory: { name: 'Memory', text: '8x 16GB DDR4' },
				power: { name: 'Power supplies', text: '2x 800W' },
				network: { name: 'Network card', text: 'HPE 530FLR, 2x 10Gb SFP+' },
				storage: { name: 'Storage controller', text: 'Smart Array P440ar' },
				expansion: { name: 'Expansion card', text: '2x 4TB NVMe' },
				...gen9
			}
		},
		{
			name: 'LZR-SIERPINSKI',
			note: 'HPE ProLiant DL360 Gen9',
			model: 'dl360gen9',
			sticks: 16,
			heatsinks: 'pipes',
			specs: [
				{ label: 'Processors', value: '2x Xeon E5-2699A v4' },
				{ label: 'Cores', value: '44 cores, 88 threads' },
				{ label: 'Memory', value: '256GB DDR4' },
				{ label: 'Storage', value: '3.84TB SAS SSD, 2.4TB SAS HDD' },
				boot
			],
			arrays: [
				bootArray,
				ssdArray,
				{ name: 'Hard drive array', text: '2x 2.4TB SAS, RAID 1', bays: [7, 8] }
			],
			parts: {
				cpu1: { name: 'Processor 1', text: 'Xeon E5-2699A v4, 22c/44t @ 2.4GHz' },
				cpu2: { name: 'Processor 2', text: 'Xeon E5-2699A v4, 22c/44t @ 2.4GHz' },
				memory: { name: 'Memory', text: '16x 16GB DDR4' },
				power: { name: 'Power supplies', text: '2x 1400W' },
				network: { name: 'Network card', text: 'HPE 366FLR, 4x 1Gb' },
				storage: { name: 'Storage controller', text: 'Smart Array P840ar' },
				...gen9
			}
		},
		{
			name: 'LZR-CANTOR',
			note: 'HPE ProLiant DL360p Gen8',
			model: 'dl360pgen8',
			sticks: 8,
			heatsinks: 'handle',
			specs: [
				{ label: 'Processors', value: '2x Xeon E5-2697 v2' },
				{ label: 'Cores', value: '24 cores, 48 threads' },
				{ label: 'Memory', value: '64GB DDR3' },
				{ label: 'Storage', value: '1TB SATA SSD, 4.8TB SAS HDD' },
				boot
			],
			arrays: [
				bootArray,
				{ name: 'SSD array', text: '2x 1TB SATA, RAID 1', bays: [3, 4] },
				{ name: 'Hard drive array', text: '4x 2.4TB SAS, RAID 10', bays: [5, 6, 7, 8] }
			],
			parts: {
				cpu1: { name: 'Processor 1', text: 'Xeon E5-2697 v2, 12c/24t @ 2.7GHz' },
				cpu2: { name: 'Processor 2', text: 'Xeon E5-2697 v2, 12c/24t @ 2.7GHz' },
				memory: { name: 'Memory', text: '8x 8GB DDR3' },
				power: { name: 'Power supplies', text: '2x 750W' },
				network: { name: 'Network card', text: 'HPE 331FLR, 4x 1Gb' },
				storage: { name: 'Storage controller', text: 'Smart Array P420i' },
				ilo: gen9.ilo, // Gen8 has iLO 4 too
				fans: { name: 'Fans', text: 'Eight of them' }
			}
		}
	] as RackServer[],
	// How many slots tall the rack is drawn. A pulled out server needs at least 11 to fit.
	slots: 12
};

// `folder` is where each car's photos live, inside src/lib/photos/cars.
export type Car = { folder: string; name: string; status?: string; text: string; specs: { label: string; value: string }[]; extras?: string[] };

export const cars: Car[] = [
	{
		folder: 'e46',
		name: 'E46 325Ci M Sport',
		text: 'Leaks oil, but no rust.',
		specs: [
			{ label: 'Year', value: '2004' },
			{ label: 'Body', value: 'Cabriolet' },
			{ label: 'Engine', value: 'M54B25, 2.5L straight six' },
			{ label: 'Power', value: '192hp, 245Nm' },
			{ label: '0-60', value: '7.7 to 8.2 seconds, depending on how it feels' },
			{ label: 'Gearbox', value: 'ZF 5HP19, 5-speed automatic' },
			{ label: 'Mileage', value: 'Almost 200k' }
		],
		extras: [
			'M Tech II bumpers, steering wheel and door trim',
			'Electric soft top',
			'Heated leather memory seats',
			'Harman Kardon sound system',
			'Factory Pro Nav with a 6 CD changer',
			'Automatic climate control',
			'Automatic wipers and headlights',
			'Parking sensors',
			'HomeLink garage door opener'
		]
	},
];

// Small line under the garage. Set it to '' to remove it.
export const projectNote = "There's a project car too, but it's not ready to show yet.";

// The past cars page. Moment of silence, please.
export const pastCarsIntro = 'Neither of them made it.';
export const pastCars: Car[] = [
	{
		folder: 'e82',
		name: 'BMW E82 123d',
		text: 'I had it for four months, then it put a hole in its own block.',
		specs: [
			{ label: 'Year', value: '2009' },
			{ label: 'Owned', value: 'March to July 2026' },
			{ label: 'Engine', value: 'N47, 2.0L twin-turbo diesel' },
			{ label: 'Power', value: '244bhp tuned, 201bhp as standard' },
			{ label: 'Ended by', value: 'A hole in the block' }
		]
	},
	{
		folder: 'swift',
		name: 'Suzuki Swift Attitude',
		text: 'The head gasket went, and it was too rusty to be worth fixing.',
		specs: [
			{ label: 'Year', value: '2007' },
			{ label: 'Owned', value: 'May 2025 to October 2026' },
			{ label: 'Engine', value: 'M15A, 1.5L four-cylinder' },
			{ label: 'Ended by', value: 'Head gasket and rust' }
		]
	}
];

// ListenBrainz username (listenbrainz.org: free, and reading needs no key).
export const listenbrainz: string = 'lazerjay7';
export const hasMusic = !!listenbrainz;

// This site, and the copy of it where new things get tried first.
export const home = 'https://jay.ax';
export const beta = 'https://test.jay.ax';
export const repo = 'lazerjay7/jay.ax-v3';

export const email = 'jay@lazerjay.dev';

// Leave href empty and the link shows as "still to add".
export const links = [
	{ label: 'Email', href: `mailto:${email}` },
	{ label: 'GitHub', href: 'https://github.com/lazerjay7' },
	{ label: 'Discord', href: `https://discord.com/users/${discord.id}` }
];
