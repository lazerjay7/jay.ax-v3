// Shown when the version at the bottom of the site is clicked.
export const changelog: { version: string; date: string; changes: string[] }[] = [
	{ version: '3.4.5', date: '2026-12-29', changes: ['Listening history over weekly/monthly/yearly are now created and stored locally, cross referenced with listenbrainz', 'Weekly, monthly and Yearly now populate all the time due to this, as LB clears these lists at the first of each respective category.'] },
	{ version: '3.4.2', date: '2026-12-29', changes: ['backend changes!!!!'] },
	{ version: '3.4.1', date: '2026-12-29', changes: ['Fixed an inconsistency with the music links in the music page.'] },
	{ version: '3.4.0', date: '2026-12-29', changes: ['New animations sitewide', 'Extra animations around the Music page, especially around now playing'] },
	{ version: '3.3.2', date: '2026-12-29', changes: ['Fixed up backend cover logic.'] },
	{ version: '3.3.1', date: '2026-12-29', changes: ['optimized how the guestbook calls the database.', 'api no longer sends all signatures at once'] },
	{ version: '3.3.0', date: '2026-12-25', changes: ['Animated album covers from Apple Music', 'apple covers are cached now', 'major codebase cleanup'] },
	{ version: '3.2.11', date: '2026-12-24', changes: ['added privacy policy'] },
	{ version: '3.2.10', date: '2026-12-24', changes: ['bug fixes'] },
	{ version: '3.2.9', date: '2026-12-24', changes: ['added a little status indicator on the music page', 'it basically shows how much listenbrainz sucks'] },
	{ version: '3.2.8', date: '2026-12-24', changes: ['Recently played no longer waits for ListenBrainz to log songs', 'listenbrainz sucks so im doing it locally now'] },
	{ version: '3.2.7', date: '2026-12-24', changes: ['visual enhancements sitewide', 'added this changelog'] },
	{ version: '3.2.6', date: '2026-12-24', changes: ['fixed now playing delay, now down to ~8 seconds', 'providing listenbrainz is actually working'] },
	{ version: '3.2.5', date: '2026-12-24', changes: ['Genres and release years for songs and albums', 'Top genres by week, month or year', 'Music still shows up when ListenBrainz is down'] },
	{ version: '3.2.1', date: '2026-12-24', changes: ['Fixed missing album covers in the top lists'] },
	{ version: '3.2.0', date: '2026-12-24', changes: ['An interactive server rack on the homelab page', 'With help from claude'] },
	{ version: '3.1.1', date: '2026-12-23', changes: ['Fixed the live decimal age not showing'] },
	{ version: '3.1.0', date: '2026-12-23', changes: ["The homepage shows what's playing", 'A bigger playing now section, top songs and play counts', 'More album covers, versioning.'] },
	{ version: '3.0.0', date: '2026-12-22', changes: ['Version 3 of the site', 'Basically its good now'] }
];
