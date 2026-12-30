#!/usr/bin/python3 -I
"""Runs a site's update script, and shows everything it does. systemd runs this as the user the script belongs to.
Usage: deploy.py <name of a site in sites.json>
"""
import fcntl, json, os, re, subprocess, sys, time

with open("/etc/site-panel/sites.json") as f:
    site = json.load(f)["sites"][sys.argv[1]]

# The script needs this lock too, so someone running it in a terminal gets to finish first.
with open(site["lock"], "a") as lock:
    try:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except BlockingIOError:
        sys.exit("An update is already running in a terminal.")

# Settings can turn up in what Docker prints while it builds, and the website shouldn't be sent those.
hidden = set()
try:
    with open(site["settings"]) as f:
        for line in f:
            value = line.partition("=")[2].strip().strip("\"'")
            if re.match(r"\s*[A-Z]\w*=", line) and len(value) >= 6 and not re.match(r"https?://|[\w.-]+\.\w+$|[\d.]+:\d+$", value):
                hidden.add(value)
except OSError:
    sys.exit("Couldn't read the site's settings, so stopping here.")


def show(text):
    for value in hidden:
        text = text.replace(value, "[hidden]")
    text = re.sub(r"\x1b\[[\d;?]*[A-Za-z]|[^\t\n\x20-\x7e\xa0-\U0010ffff]", "", text)
    sys.stdout.write(text)
    sys.stdout.flush()


class Follow:
    """Whole lines from a file that something else is still writing."""

    def __init__(self, path):
        self.path, self.file, self.rest = path, None, ""

    def lines(self, last=False):
        if not self.file:
            try:
                self.file = open(self.path, errors="replace")
            except FileNotFoundError:
                return []
        *whole, self.rest = (self.rest + self.file.read()).split("\n")
        if last and self.rest:
            whole, self.rest = [*whole, self.rest], ""
        return whole


# The script's own log has the details, and what it prints has the steps. This puts both together.
if os.path.exists(site["log"]):
    os.remove(site["log"])
details = Follow(site["log"])
script = subprocess.Popen([site["script"]], stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
os.set_blocking(script.stdout.fileno(), False)
steps, part, begun = [], b"", False


def show_steps(finished):
    """Everything printed up to the next tick, or past one if a step has finished."""
    if finished and steps:
        show(steps.pop(0))
    while steps and "✓" not in steps[0]:
        show(steps.pop(0))


while True:
    ended = script.poll() is not None  # before reading, so nothing written just before it ended is missed
    lines = details.lines(last=ended)
    while chunk := script.stdout.read(65536):
        part += chunk
    whole, newline, part = part.rpartition(b"\n")
    if ended:
        whole, part = whole + newline + part, b""
    steps += (whole + newline if not ended else whole).decode(errors="replace").splitlines(keepends=True)
    for line in lines:
        # Fast steps can all arrive at once. Each "==" starts one, so the tick for the one before goes first.
        if line.startswith("== "):
            show_steps(finished=begun)
            begun = True
        show(f"| {line}\n")
    while steps:
        show(steps.pop(0))
    if ended:
        break
    time.sleep(0.2)
show("\n")
sys.exit(script.returncode if script.returncode >= 0 else 1)
