import { defineEnvVars } from '@sveltejs/kit/env';

// All optional: without them the site still runs, the guestbook stays in preview, no Discord activity shows
// and everyone is a millennium baby.
const optional = (v: string | undefined) => v ?? '';

export const variables = defineEnvVars({
	DISCORD_CLIENT_ID: { schema: optional },
	DISCORD_CLIENT_SECRET: { schema: optional },
	DISCORD_BOT_TOKEN: { schema: optional },
	SESSION_SECRET: { schema: optional },
	BIRTHDAY: { schema: (v: string | undefined) => (/^\d{4}-\d\d-\d\d$/.test(v ?? '') ? v! : '2000-01-01') },
	DATA_DIR: { schema: (v: string | undefined) => v || 'data' }
});
