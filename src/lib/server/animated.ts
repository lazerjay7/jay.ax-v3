// Finds Apple Music's animated album covers. Apple's public search doesn't list them, but an album's own page does.
// The page isn't an official API, so it can change without warning. If it does, covers just stop moving,
// like they did for the first hundred years.
import { stored } from './lookups.ts';

const WIDTH = 480; // the largest a cover is shown, 15rem, on a sharp screen

async function page(url: string) {
	const res = await fetch(url, { signal: AbortSignal.timeout(10000) });
	if (!res.ok) throw new Error(`Apple Music ${res.status}`);
	return res.text();
}

type Header = { contentDescriptor?: { identifiers?: { storeAdamID?: string } }; videoArtwork?: { dictionary?: { motionDetailSquare?: { video?: string } } } | null };

/** The playlist for an album's animated cover, or null if it doesn't have one. */
function playlist(html: string, album: string): string | null {
	const data = /<script[^>]*id="serialized-server-data"[^>]*>(.*?)<\/script>/s.exec(html)?.[1];
	const sections: { items?: Header[] }[] | undefined = data && JSON.parse(data).data?.[0]?.data?.sections;
	// Other albums are on the page too, so make sure it's this one.
	const header = Array.isArray(sections) && sections.flatMap((s) => s.items ?? []).find((x) => 'videoArtwork' in x && x.contentDescriptor?.identifiers?.storeAdamID === album);
	if (!header) throw new Error("Apple Music's album page has changed");
	return header.videoArtwork?.dictionary?.motionDetailSquare?.video ?? null;
}

/** The smallest version that's sharp enough. H.264, because not every browser plays the others. */
function smallest(list: string, base: string): string | null {
	const versions = [...list.matchAll(/^#EXT-X-STREAM-INF:(.*)\r?\n(\S+)/gm)]
		.map(([, about, path]) => ({
			url: new URL(path, base).href, h264: about.includes('CODECS="avc1'),
			width: Number(/RESOLUTION=(\d+)/.exec(about)?.[1]), rate: Number(/[:,]BANDWIDTH=(\d+)/.exec(`,${about}`)?.[1])
		}))
		.filter((v) => v.h264 && v.width >= WIDTH)
		.sort((a, b) => a.width - b.width || a.rate - b.rate);
	return versions[0]?.url ?? null;
}

/** The address of an album's animated cover, from its Apple Music address, or null if it doesn't have one. */
export async function animated(url: string): Promise<string | null> {
	const [, country, album] = /^https:\/\/music\.apple\.com\/([a-z]{2})\/album\/(?:[^/?]+\/)?(\d+)/.exec(url) ?? [];
	if (!album) return null;
	return stored(`animated\n${album}`, async () => {
		const master = playlist(await page(`https://music.apple.com/${country}/album/${album}`), album);
		const version = master && smallest(await page(master), master);
		if (!version) return null;
		// Each version is one ordinary MP4, which the playlist lists in pieces.
		const file = /^#EXT-X-MAP:.*URI="([^"]+\.mp4)"/m.exec(await page(version))?.[1];
		return file ? new URL(file, version).href : null;
	});
}
