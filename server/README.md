# The server's half of the admin page

`/admin/server` shows how the server and its containers are doing, and can redeploy sites. The website can't do either by itself, and that's deliberate: anything that can use Docker has full control of the server.

| File | What it does | Runs as |
|---|---|---|
| `collect.py` | Every 10 seconds, writes the status to files | root |
| `request.py` | Takes the name of a site from a socket, and starts its deploy | root |
| `deploy.py` | Runs that site's update script and writes the log | ubuntu |

The website gets one folder, which it can't write to. It can read the files, and send the socket a name that's in `sites.json`. If someone broke into the website, that's all they could do too: look, and redeploy what's already on GitHub.

## Rules worth keeping

- Never give the website Docker's socket, even read-only.
- `request.py` only takes names. No commands, branches, paths or options.
- Leave out containers' environment variables and whole command lines, as they can have passwords in.
- Only the real site gets the folder. The test site runs code that hasn't been checked yet.
- Deploying the site doesn't update what's in here, so a change to the repo can't change what runs as root.

## Installing it

1. Copy this folder to the server, copy `sites.example.json` to `sites.local.json`, and fill it in. Git ignores that one.
2. Run `sudo ./install.sh`. Run it again after changing anything here.
3. Give the website the folder, with a `compose.override.yaml` next to its `compose.yaml` on the server. Then run `docker compose up -d`.

   ```yaml
   services:
     site:
       volumes: ['/var/lib/site-panel/public:/panel:ro']
   ```

4. To show which commit is live, each update script writes it down once it's finished, to the `deployed` file in `sites.json`:

   ```sh
   git -C "$CACHE" log -1 --format="%H%x09$(date -Iseconds)%x09%s" FETCH_HEAD >"$HOME/.cache/jayax-deployed"
   ```

If a deploy breaks the website, this page goes with it. The update scripts still work from a terminal.

## Removing it

```sh
sudo systemctl disable --now site-panel.service site-panel-request.socket
sudo rm -r /usr/local/lib/site-panel /etc/site-panel /var/lib/site-panel /etc/systemd/system/site-{panel,deploy}*
sudo systemctl daemon-reload
```

Take the `compose.override.yaml` away first.
