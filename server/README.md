# The server's half of the admin page

`/admin/server` shows how the server and its containers are doing, and can redeploy sites and restart their containers. The website can't do either by itself, and that's deliberate: anything that can use Docker has full control of the server.

| File | What it does | Runs as |
|---|---|---|
| `collect.py` | Every 10 seconds, writes the status to files | root |
| `request.py` | Takes the name of a site from a socket, and starts its deploy or restart | root |
| `deploy.py` | Runs that site's update script and writes the log | ubuntu |
| `restart.py` | Restarts that site's container and logs how it comes back | root |

The website gets one folder, which it can't write to. It can read the files, and send the socket a name that's in `sites.json`. If someone broke into the website, that's all they could do too: look, redeploy what's already on GitHub, and restart the containers in that list.

Deploying needs a Discord login from the last 10 minutes. Restarting only needs to be logged in as an admin.

## Rules worth keeping

- Never give the website Docker's socket, even read-only.
- `request.py` only takes names, and whether to deploy or restart. No commands, branches, paths or options.
- Leave out containers' environment variables and whole command lines, as they can have passwords in.
- Only the real site gets the folder. The test site runs code that hasn't been checked yet.
- Deploying the site doesn't update what's in here, so a change to the repo can't change these scripts. That's all it promises: see below.

## The branch is the root password

A deploy builds and starts whatever is on the branch, and `compose.yaml` and the `Dockerfile` are on it too. A commit that adds `privileged: true` or mounts `/` has full control of the server once it's deployed, without touching anything in this folder. So whoever can push to a deployed branch can take over the server.

- Protect `main` on GitHub, use two-factor login, and read changes to the Docker files before merging them.
- Have the update scripts refuse a changed Docker setup unless someone's at a terminal: step 5 below.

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

5. Have each update script check for changes to the Docker setup, after it fetches and before it changes or builds anything. The button has no terminal, so it stops there. It also stops if it can't tell what's live, so do step 4 first:

   ```sh
   live=$(cut -f1 "$HOME/.cache/jayax-deployed" 2>/dev/null || true)
   if [ ! -t 0 ] && ! git -C "$CACHE" diff --quiet "${live:-unknown}" FETCH_HEAD -- Dockerfile .dockerignore 'compose*' 'docker-compose*'; then
     echo "✗ The Docker setup has changed, or it can't tell. Read the changes, then deploy from a terminal."
     exit 1
   fi
   ```

   `$CACHE` needs the live commit in it as well as the newest one, so a clone with a depth of 1 won't do.

If a deploy breaks the website, this page goes with it. The update scripts still work from a terminal.

## Removing it

```sh
sudo systemctl disable --now site-panel.service site-panel-request.socket
sudo rm -r /usr/local/lib/site-panel /etc/site-panel /var/lib/site-panel /etc/systemd/system/site-{panel,deploy,restart}*
sudo systemctl daemon-reload
```

Take the `compose.override.yaml` away first.
