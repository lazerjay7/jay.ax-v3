#!/usr/bin/python3 -I
"""Restarts a site's container, and shows what it logs while it comes back. systemd runs this as root, for Docker.
Usage: restart.py <name of a site in sites.json>
"""
import fcntl, json, os, re, subprocess, sys, time

MOST = 45  # seconds to watch it start
with open("/etc/site-panel/sites.json") as f:
    site = json.load(f)["sites"][sys.argv[1]]
container = site["container"]


def docker(*command, **options):
    return subprocess.run(["docker", *command], capture_output=True, text=True, stdin=subprocess.DEVNULL, **options)


def show(text):
    """Only plain text, and nothing that looks like the lines that mark where a log starts and ends."""
    text = re.sub(r"\x1b\[[\d;?]*[A-Za-z]|[^\t\x20-\x7e\xa0-\U0010ffff]", "", text.rstrip("\n"))[:2000]
    print(" " + text if text.startswith("@") else text, flush=True)


# An update script swaps the container for a new one, so don't get in its way.
lock = None
if os.path.exists(site.get("lock", "")):
    lock = open(site["lock"])
    try:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except BlockingIOError:
        show("  ✗ An update is running. Try again when it's done.")
        sys.exit(1)

show(f"Restarting {container}")
began, since = time.monotonic(), f"{time.time():.3f}"
result = docker("restart", container, timeout=120)
if lock:
    lock.close()
if result.returncode:
    show(f"  ✗ {result.stderr.strip()}")
    sys.exit(1)
show(f"  ✓ Restarted in {time.monotonic() - began:.0f}s")

logs = subprocess.Popen(
    ["docker", "logs", "--follow", "--since", since, container],
    stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
)
os.set_blocking(logs.stdout.fileno(), False)
rest, up, end = b"", time.monotonic(), None
while end is None:
    time.sleep(0.5)
    state = json.loads(docker("inspect", "--format", "{{json .State}}", container, timeout=10).stdout or "{}")
    health, seconds = (state.get("Health") or {}).get("Status"), time.monotonic() - up
    if state.get("Status") != "running":
        end = (1, f"  ✗ It stopped again, with code {state.get('ExitCode', '?')}")
    elif health == "unhealthy":
        end = (1, "  ✗ It's running, but not healthy")
    elif seconds > 5 and health == "healthy":
        end = (0, "  ✓ Healthy")
    elif seconds > (MOST if health else 10):
        end = (0, "  ✓ Running" + (", and still starting" if health else ""))
    # After looking at how it is, so the last thing it said is in here too.
    while chunk := logs.stdout.read(65536):
        rest += chunk
    *lines, rest = rest.split(b"\n")
    for line in lines:
        show(line.decode(errors="replace"))
logs.kill()
if rest:
    show(rest.decode(errors="replace"))
show(end[1])
sys.exit(end[0])
