import { defineEnvVars } from '@sveltejs/kit/env';

// All optional: without them the site still runs, the guestbook stays in preview, no Discord activity shows
// and everyone is a millennium baby.
const optional = (v: string | undefined) => v ?? '';

export const variables = defineEnvVars({
	DISCORD_CLIENT_ID: { schema: optional },
	DISCORD_CLIENT_SECRET: { schema: optional },
	DISCORD_BOT_TOKEN: { schema: optional },
	SESSION_SECRET: { schema: optional },
	// Discord ids of anyone else who can use the admin pages, separated by commas. The owner always can.
	ADMIN_IDS: { schema: (v: string | undefined) => (v ?? '').split(/[\s,]+/).filter((id) => /^\d{17,20}$/.test(id)) },
	BIRTHDAY: { schema: (v: string | undefined) => (/^\d{4}-\d\d-\d\d$/.test(v ?? '') ? v! : '2000-01-01') },
	// Labels the test site. Fixed when the site is built, so nothing can switch it on afterwards.
	BETA: { public: true, static: true, schema: (v: string | undefined) => v === '1' },
	// Another copy of this site to get the listening from, instead of asking ListenBrainz twice.
	MUSIC_FROM: { schema: optional },
	// Where the server leaves its status for the admin page. See server/README.md.
	PANEL_DIR: { schema: (v: string | undefined) => v || '/panel' },
	DATA_DIR: { schema: (v: string | undefined) => v || 'data' }
});
