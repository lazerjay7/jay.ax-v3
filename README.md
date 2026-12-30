# jay.ax

[![///jay in white on black, with red slashes](static/social-card.png)](https://jay.ax)

The code behind [jay.ax](https://jay.ax), my personal site. It has my homelab, my cars, whatever I'm listening to, and a guestbook you can sign.

This is version 3. The look is (heavily) inspired by [affa.nz](https://affa.nz), and is based on the original codebase of v2, it's technically improved, but it still sucks. (how many api calls a minute??)

This site has been created with the help of Claude (thanks claude). I use it as a tool to speed up my process, but I do not rely on it. Claude was not involved with the original design process of the site and it has not been used to create (or modify) any art or images.
## What's in it

- **[Homelab](https://jay.ax/homelab):** a rack of my servers. Click one to slide it out with its lid off, then point at the parts to see what they are. This is still a work in progress.
- **[Garage](https://jay.ax/garage):** the car(s) I have now, and [the ones that didn't make it](https://jay.ax/past-cars).
- **[Music](https://jay.ax/music):** the song playing now, recent songs, and top albums, artists, songs and genres. Some covers are animated thanks to Apple Music (at least, they're supposed to be)
- **[Guestbook](https://jay.ax/#guestbook):** log in with Discord and draw a signature. They are submitted to me for manual approval.

There are no ads, analytics or tracking. I have included a [privacy policy](https://jay.ax/privacy) because it's required for the Discord Auth.

## How it works

It's built with [SvelteKit](https://svelte.dev/docs/kit), Svelte 5 and TypeScript, and runs on Node 26 in Docker, behind Traefik. It has no runtime npm dependencies.

Pages are turned into plain HTML when the site is built. A small Node server hands them out and runs the live parts, which the browser asks for after the page loads. If an outside service is down, only its part of the page is affected.

### Guestbook

Signatures are stored as SVG path text in SQLite, so they're tiny, sharp at any size and match the theme. I've designed it to rely on Discord Login to prevent duplicate signatures and spam. Logins are a signed cookie that lasts 30 days.
Nothing is sent to the browser until you scroll near the guestbook, and then only the newest 16 signatures (8 on phones). "Show more" asks the server for the next 16.

### Discord status

The server connects to Discord's gateway with its own bot and follows my status. I could've used Lanyard, but that's boring, so the site connects to Discord's Gateway at runtime.
### Music

Apple Music has no simple way to share what I'm playing, so songs go through [FastScrobbler](https://github.com/kevinlim512/FastScrobbler)to [ListenBrainz](https://listenbrainz.org), then here.

- **Playing now:** the server checks ListenBrainz every few seconds and shares the answer between visitors, so more visitors doesn't mean more requests.
- **Recent songs:** ListenBrainz can take hours to log a song, so the server also keeps its own list of the last 200. I've added a little status indicator to show how behind ListenBrainz is.
- **Covers:** these come from the [Cover Art Archive](https://coverartarchive.org), then Apple, and are stored on the server, at up to 1200 pixels wide. Large ones show a smaller copy first while they load. Your browser never contacts either of them.
- **Animated covers:** Apple's search doesn't list these, so the server finds them on the album's Apple Music page. That isn't an official API, so it could stop working any day. The still cover is always underneath.
- **Links:** songs, albums and artists open in Apple Music, or ListenBrainz if Apple doesn't have them.
- **Genres and years:** these come from [MusicBrainz](https://musicbrainz.org), failing that, Apple Music is queried. MusicBrainz's answers are kept for good, and refreshed in the background.
- **Top lists:** these cover the last 7, 30 and 365 days, and the server adds them up itself, because ListenBrainz's own can be days old or missing. It keeps a copy of every listen for good, checks it against what it heard me play, and fills in anything either of them missed. They're ready ahead of time, so switching between them is instant.
- **ListenBrainz sucks**: it sucks. i hate it. I use it because LastFM made their API paid and I don't want to pay for it.

## Run it yourself

You need Node 26.

```sh
npm install
npm run dev
```

Then open http://localhost:5173. It works without any settings: the guestbook runs as a preview that only saves in your own browser, the Discord status is hidden, and I'm apparently born on 1 January 2000.

| Command | What it does |
|---|---|
| `npm run dev` | Runs the site and updates as you edit |
| `npm run check` | Looks for type and Svelte mistakes |
| `npm run build` | Builds the production version into `build` |

### Settings

Copy `.env.example` to `.env` and fill in what you need. Obviously, if you're cloning the repo, don't commit .env.

| Name | What it's for |
|---|---|
| `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET` | Guestbook login |
| `DISCORD_BOT_TOKEN` | Discord status |
| `SESSION_SECRET` | Signs login cookies. At least 32 characters, or signing in stays off. Make one with `openssl rand -hex 32` |
| `ADMIN_IDS` | Discord IDs of anyone else who can use `/admin`, separated by commas. They can do everything there, including deploying. Set it on a test copy too |
| `BIRTHDAY` | Works out the age on the homepage, as `2000-12-31`. Docker needs it |
| `SITE_HOST` | The address used for Discord login, set by Docker. Defaults to `jay.ax` |
| `LISTEN` | Where Docker listens. Defaults to `172.17.0.1:8090`. Always include an address: a port on its own opens the site to the internet |
| `BETA` | Set to `1` on a test copy of the site to label every page "beta", say how its branch compares with `main` on GitHub, and stop new guestbook signatures. If it uses the same Discord app as the real site, being logged in there gets you into its `/admin` too. Leave it out on the real one |
| `MUSIC_FROM` | Set to the real site's `LISTEN` address on a test copy, such as `http://172.17.0.1:8090`, to get what I'm playing and have played from there instead of asking ListenBrainz twice. Leave it out on the real one |
| `PANEL_DIR` | The folder the server leaves its status in, for `/admin/server`. Defaults to `/panel`. See [`server/README.md`](server/README.md) |
| `DATA_DIR` | Where the databases and covers go. Defaults to `data`, and Docker sets its own |

For the Discord parts, make an app in the [developer portal](https://discord.com/developers/applications):

1. On **OAuth2**, add the redirects `https://your-address/auth/discord/callback` and `http://localhost:5173/auth/discord/callback`.
2. On **Bot**, switch on **Presence Intent** and copy the token.
3. Add the bot to a server you're in. It needs no permissions there.

### Docker

```sh
docker compose up -d --build --wait
```

The container has a read-only file system and a 512MB memory limit. By default it listens on Docker's own network address, for a reverse proxy to pick up. `traefik.yml` is the one I use, with HTTPS, compression, security headers and a limit on login attempts.

Signatures, covers and music data live in the `jayax_guestbook` volume, so they survive updates. `docker compose down -v` deletes them, and there's no undo.

## Where things live

```text
src/
  app.css              colors, fonts and shared styles
  app.html             page shell; applies a saved theme before anything shows
  hooks.server.ts      starts and stops the Discord bot and the check for what's playing
  lib/
    content.ts         all the words and details: start here
    changelog.ts       what changed in each version
    chassis.ts         where the parts sit inside each server model
    photos/            pictures, picked up by themselves (see its README)
    *.svelte           the pieces that make up the pages
    server/            server only: login, guestbook, Discord, music and covers
  routes/              pages, API and login
server/                the server's half of the admin page, installed separately
static/                files served as they are
```

| To change                              | Edit |
|---|---|
| Words, links, cars, servers, usernames | `src/lib/content.ts` |
| Photos                                 | `src/lib/photos` |
| Colors, fonts, light and dark          | `src/app.css`, and `src/error.html` for the fallback error page |
| The site's address                     | `SITE_HOST`, `traefik.yml`, `src/lib/Page.svelte` and `src/routes/+page.svelte` |
| The version number                     | Run `npm version 3.4.0 --no-git-tag-version` with the new number, then add it to `src/lib/changelog.ts` |
| What the site stores or shares         | The privacy policy too, in `src/routes/privacy` |

## If something's wrong

Start with `docker compose logs --tail 50`.

| Problem | Check |
|---|---|
| No Discord status | The log's `[discord]` lines, Presence Intent, and that the bot shares a server with you |
| Guestbook says "Preview" | The Discord client ID and secret are set, and `SESSION_SECRET` is at least 32 characters |
| Discord refuses the login | The redirect in the developer portal matches the site's address exactly |
| Songs don't appear | Whether ListenBrainz shows them as playing now. If not, it's the scrobbler |
| An album cover stopped moving | The log's `[music]` lines. Apple has probably changed its page |

## Licence

The code is [MIT](LICENSE). The photos in `src/lib/photos` are mine and not included, so please swap them for your own.
