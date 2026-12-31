#!/usr/bin/python3 -I
"""Answers one request to deploy a site or restart its container. systemd runs it, as root, each time the website connects to the socket.

All it takes is the name of a site that's in sites.json, with "restart" before it for a restart. That's on purpose: if somebody broke into the website, the most
they could do from here is deploy what's already on GitHub, or restart what's already running. Don't add anything that takes a command, path or branch.
"""
import fcntl, json, os, select, subprocess, time

CONFIG = "/etc/site-panel/sites.json"
FOLDER = "/var/lib/site-panel/public"
REST = 60  # seconds before the same site can be deployed again


def answer():
    if not select.select([0], [], [], 5)[0]:
        return "unknown"
    asked = os.read(0, 64).decode("ascii", "replace").split()
    kind = "restart" if len(asked) == 2 and asked[0] == "restart" else "deploy"
    if len(asked) != (2 if kind == "restart" else 1):
        return "unknown"
    name = asked[-1]
    with open(CONFIG) as f:
        site = json.load(f)["sites"].get(name)
    if not site or not site.get("script" if kind == "deploy" else "container"):
        return "unknown"

    # One request at a time, or two at once could both think nothing's running.
    with open("/run/site-panel-request.lock", "w") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        units = subprocess.run(
            ["systemctl", "list-units", "site-deploy@*", "site-restart@*", "--state=active,activating,deactivating", "--no-legend", "--plain"],
            capture_output=True, text=True, check=True,
        )
        if units.stdout.strip():
            return "busy"
        log = f"{FOLDER}/{kind}-{name}.log"
        if os.path.exists(log):
            if kind == "deploy" and time.time() - os.path.getmtime(log) < REST:
                return "wait"
            os.replace(log, f"{FOLDER}/{kind}-{name}.previous.log")
        os.umask(0o027)
        with open(log, "x") as f:
            f.write(f"@started {int(time.time() * 1000)}\n")
        started = subprocess.run(["systemctl", "start", "--no-block", f"site-{kind}@{name}.service"], capture_output=True)
        if started.returncode:
            with open(log, "a") as f:
                f.write("@finished failed\n")
            return "failed"
    return "started"


print(answer(), flush=True)
