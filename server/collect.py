#!/usr/bin/python3 -I
"""Writes how the server is doing to files the admin page can read. Runs as root, because Docker needs it.

The website is only given the folder these end up in, and can't write to it. So nothing private goes in: containers are
copied field by field rather than whole, which leaves out their environment variables.
"""
import glob, ipaddress, json, os, pwd, re, shutil, socket, sqlite3, ssl, subprocess, sys, time, urllib.error, urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime

CONFIG = "/etc/site-panel/sites.json"
FOLDER = "/var/lib/site-panel/public"
EVERY = 10  # seconds between checks
DAY = 1440  # minutes of history to keep


def run(*command, timeout=30):
    try:
        return subprocess.run(command, capture_output=True, text=True, stdin=subprocess.DEVNULL, timeout=timeout)
    except (OSError, subprocess.TimeoutExpired) as problem:
        return subprocess.CompletedProcess(command, 1, "", str(problem))


def read(path):
    try:
        with open(path) as f:
            return f.read()
    except OSError:
        return ""


def write(name, text):
    """In one go, so the website never reads half a file."""
    path = os.path.join(FOLDER, name)
    with open(path + ".new", "w") as f:
        f.write(text)
    os.replace(path + ".new", path)


def attempt(check, otherwise):
    """One thing going wrong shouldn't take the rest of the page with it."""
    try:
        return check()
    except Exception as problem:
        print(f"{check.__name__}: {problem!r}", file=sys.stderr, flush=True)
        return otherwise


def ms(when):
    """Docker's dates, or None for its year 1, which means never."""
    return None if when.startswith("0001") else int(datetime.fromisoformat(when).timestamp() * 1000)


# --- The server itself ---

class Meter:
    """How much something went up by since last time."""

    def __init__(self):
        self.last = {}

    def __call__(self, name, value):
        before, self.last[name] = self.last.get(name, value), value
        return max(0, value - before)


grew, last_check = Meter(), 0.0


def server():
    global last_check
    now = time.monotonic()
    seconds, last_check = max(now - last_check, 0.001), now

    busy = list(map(int, read("/proc/stat").split("\n")[0].split()[1:9]))
    total, idle = grew("total", sum(busy)), grew("idle", busy[3] + busy[4])
    memory = {k: int(v.split()[0]) * 1024 for k, v in (line.split(":") for line in read("/proc/meminfo").splitlines())}
    disk = shutil.disk_usage("/")

    # Only the way out to the internet. Docker's own networks would count everything twice.
    out = re.search(r"^(\S+)\t00000000\t", read("/proc/net/route"), re.M)
    counts = re.search(rf"^\s*{re.escape(out[1])}:\s*(.*)$", read("/proc/net/dev"), re.M)[1].split() if out else [0] * 9
    return {
        "name": os.uname().nodename,
        "system": (re.search(r'^PRETTY_NAME="?([^"\n]*)', read("/etc/os-release"), re.M) or ["", "Linux"])[1],
        "kernel": os.uname().release,
        "since": int((time.time() - float(read("/proc/uptime").split()[0])) * 1000),
        "cores": os.cpu_count(),
        "load": os.getloadavg(),
        "cpu": round(100 * (total - idle) / total, 1) if total else 0,
        "memory": {"used": memory["MemTotal"] - memory["MemAvailable"], "total": memory["MemTotal"]},
        "disk": {"used": disk.used, "total": disk.used + disk.free},
        "network": {"in": round(grew("in", int(counts[0])) / seconds), "out": round(grew("out", int(counts[8])) / seconds)},
    }


def upkeep():
    """Slower things that hardly change."""
    updates = re.match(r"(\d+);(\d+)", run("/usr/lib/update-notifier/apt-check").stderr)
    space = [json.loads(line) for line in run("docker", "system", "df", "--format", "json", timeout=60).stdout.splitlines()]
    failed = run("systemctl", "--failed", "--no-legend", "--plain").stdout.splitlines()
    return {
        "updates": {"all": int(updates[1]), "security": int(updates[2])} if updates else None,
        "restart": os.path.exists("/run/reboot-required"),
        "failed": [line.split()[0] for line in failed if line.strip()],
        "docker": run("docker", "version", "--format", "{{.Server.Version}}").stdout.strip(),
        "space": [{"type": s["Type"], "size": s["Size"], "spare": s["Reclaimable"]} for s in space],
    }


def biggest():
    """What's using the most memory. Names only: whole commands can have passwords in."""
    found = {}
    for line in run("ps", "-eo", "rss=,comm=").stdout.splitlines():
        size, name = line.split(None, 1)
        found[name] = found.get(name, 0) + int(size) * 1024
    return [{"name": n, "memory": m} for n, m in sorted(found.items(), key=lambda x: -x[1])[:8]]


# --- Containers ---

def routes(folder):
    """[(web address, host, port it's sent to)] from Traefik's files."""
    import yaml
    http = [f["http"] for f in (yaml.safe_load(read(p)) for p in glob.glob(f"{folder}/*.yml")) if f and f.get("http")]
    services = {name: s for h in http for name, s in (h.get("services") or {}).items()}
    found = {}
    for router in (r for h in http for r in (h.get("routers") or {}).values()):
        for host in re.findall(r"Host\(`([^`]+)`\)", router.get("rule", "")):
            for to in services.get(router.get("service"), {}).get("loadBalancer", {}).get("servers", []):
                if target := re.match(r"https?://([^:/]+)(?::(\d+))?", to.get("url", "")):
                    found[f"https://{host}", target[1], target[2] or "80"] = True
    return list(found)


def game_servers(database):
    """{container name: name in the Pelican panel}. "immutable" makes sure the panel's database is never locked."""
    if not database:
        return {}
    db = sqlite3.connect(f"file:{database}?immutable=1", uri=True)
    try:
        return dict(db.execute("select uuid, name from servers"))
    finally:
        db.close()


def ports(published):
    """[{ports: "8090 → 3000", protocol, where, internal}], with runs of ports joined up."""
    protocols = {}
    for ip, outer, inner, protocol in published:
        where = "all addresses" if ip in ("0.0.0.0", "::", "") else ip
        protocols.setdefault((where, outer, inner), set()).add(protocol)
    groups = {}
    for (where, outer, inner), p in sorted(protocols.items()):
        groups.setdefault((where, "+".join(sorted(p))), []).append((outer, inner))
    found = []
    for (where, protocol), pairs in groups.items():
        runs = []  # [first, last, difference between the outside and inside ports]
        for outer, inner in pairs:
            if runs and runs[-1][1] == outer - 1 and runs[-1][2] == inner - outer:
                runs[-1][1] = outer
            else:
                runs.append([outer, outer, inner - outer])
        span = lambda a, b: str(a) if a == b else f"{a}-{b}"
        found.append({
            "ports": ", ".join(span(a, b) + (f" → {span(a + d, b + d)}" if d else "") for a, b, d in runs),
            "protocol": protocol, "where": where,
            "internal": where != "all addresses" and ipaddress.ip_address(where).is_private,
        })
    return found


def container(c, s, sent_to, games):
    state, labels, name = c["State"], c["Config"].get("Labels") or {}, c["Name"].lstrip("/")
    networks = c["NetworkSettings"]["Networks"] or {}
    service = labels.get("com.docker.swarm.service.name")
    published = [
        (b["HostIp"], int(b["HostPort"]), int(inside.split("/")[0]), inside.split("/")[1])
        for inside, bindings in (c["NetworkSettings"]["Ports"] or {}).items() for b in bindings or []
    ]
    # A swarm service such as pelican_panel can also be reached as just "panel".
    names = {name, *(a for n in networks.values() for a in n.get("Aliases") or [])}
    if service:
        names |= {service, service.removeprefix(labels.get("com.docker.stack.namespace", "") + "_")}
    up = state["Status"] in ("running", "restarting", "paused")
    return {
        "id": c["Id"][:12], "name": games.get(name) or service or name, "container": name,
        "image": c["Config"]["Image"].split("@")[0],
        "status": state["Status"], "up": up, "health": (state.get("Health") or {}).get("Status"),
        "code": state["ExitCode"], "since": ms(state["StartedAt"] if up else state["FinishedAt"]),
        "restarts": c["RestartCount"], "starved": state["OOMKilled"],
        "stats": s and {
            "cpu": float(s["CPUPerc"].rstrip("%")), "share": float(s["MemPerc"].rstrip("%")),
            "memory": s["MemUsage"].split(" / ")[0], "limit": s["MemUsage"].split(" / ")[1] if c["HostConfig"]["Memory"] else None,
            "network": s["NetIO"].split(" / "), "disk": s["BlockIO"].split(" / "), "processes": int(s["PIDs"]),
        },
        "web": [url for url, host, port in sent_to if up and (host in names or any(
            str(outer) == port and (ip == host or ip == "0.0.0.0" and host[0].isdigit()) for ip, outer, _, _ in published
        ))],
        "ports": ports(published),
        "networks": sorted(networks),
        "data": [m.get("Name") or m["Source"] for m in c["Mounts"] if not m["Source"].startswith("/etc/")],
    }


def containers(sent_to, games):
    ids = run("docker", "ps", "-aq", "--no-trunc")
    if ids.returncode:
        raise RuntimeError(ids.stderr.strip())
    if not ids.stdout.strip():
        return []
    # One can disappear before it's inspected. Docker still returns the rest, so the exit code doesn't matter.
    found = json.loads(run("docker", "inspect", *ids.stdout.split()).stdout or "[]")
    lines = run("docker", "stats", "--no-stream", "--no-trunc", "--format", "json").stdout.splitlines()
    stats = {s["ID"]: s for s in map(json.loads, lines)}
    all_of_them = [container(c, stats.get(c["Id"]), sent_to, games) for c in found]
    return sorted(all_of_them, key=lambda c: (not c["up"], c["health"] != "unhealthy", c["name"].lower(), c["container"]))


# --- Sites ---

def answers(site):
    """{code, ms}. The code is 0 if it didn't answer at all."""
    started = time.monotonic()
    try:
        ask = urllib.request.Request(site["url"], headers={"user-agent": "site-panel/1.0"})
        code = urllib.request.urlopen(ask, timeout=10).status
    except urllib.error.HTTPError as problem:
        code = problem.code
    except OSError:
        code = 0
    return {"code": code, "ms": round((time.monotonic() - started) * 1000)}


def certificate(site):
    """When its HTTPS certificate runs out."""
    host = re.match(r"https://([^/:]+)", site["url"])[1]
    with socket.create_connection((host, 443), 10) as plain, ssl.create_default_context().wrap_socket(plain, server_hostname=host) as s:
        return int(ssl.cert_time_to_seconds(s.getpeercert()["notAfter"]) * 1000)


def newest(site):
    """The newest commit on GitHub. Asked as the user who deploys, who has the key if it's a private one."""
    if not site.get("repo"):
        return None
    ssh = "ssh -o BatchMode=yes -o ConnectTimeout=10" + (f" {site['ssh']}" if site.get("ssh") else "")
    answer = run(
        "runuser", "-u", site["user"], "--", "env", "GIT_TERMINAL_PROMPT=0", f"HOME={pwd.getpwnam(site['user']).pw_dir}",
        f"GIT_SSH_COMMAND={ssh}", "git", "ls-remote", site["repo"], f"refs/heads/{site['branch']}",
    )
    return answer.stdout.split()[0] if answer.stdout.strip() else None


def deployed(site):
    """The commit that's live. The update scripts write it down when they finish."""
    commit, when, subject = (read(site.get("deployed", "")).strip().split("\t", 2) + ["", "", ""])[:3]
    return {"commit": commit, "at": ms(when), "subject": subject} if commit and when else None


def main():
    global FOLDER
    once = "--once" in sys.argv  # for testing: check everything one time, into the folder given
    if once:
        FOLDER = sys.argv[-1]
    config = json.loads(read(sys.argv[-2] if once else CONFIG))
    sites = config["sites"]
    os.umask(0o027)  # only root and the group the folder belongs to

    history = attempt(lambda: json.loads(read(f"{FOLDER}/history.json") or "[]"), [])
    due = dict.fromkeys(("minute", "half", "slow"), 0.0)

    def every(name, seconds):
        if time.monotonic() < due[name]:
            return False
        due[name] = time.monotonic() + seconds
        return True

    server()  # the first one has nothing to compare with
    time.sleep(1)
    sent_to, games, slow, certs, latest, answering = [], {}, {}, {}, {}, {}
    with ThreadPoolExecutor(8) as pool:
        ask = lambda check: dict(zip(sites, pool.map(lambda s: attempt(lambda: check(s), None), sites.values())))
        while True:
            started = time.monotonic()
            if every("slow", 600):
                slow, certs, latest = attempt(upkeep, slow), ask(certificate), ask(newest)
            if every("half", 30):
                sent_to = attempt(lambda: routes(config["routes"]), sent_to)
                games = attempt(lambda: game_servers(config.get("pelican")), games)
                answering = ask(answers)

            now, problem, found = attempt(server, None), "", []
            try:
                found = containers(sent_to, games)
            except Exception as why:
                problem = str(why)[:300]
            write("status.json", json.dumps({
                "at": int(time.time() * 1000), "server": now, "upkeep": slow, "biggest": attempt(biggest, []),
                "containers": found, "problem": problem,
                "sites": [{
                    "id": id, "title": s["title"], "url": s["url"], "container": s["container"], "branch": s.get("branch"),
                    "source": s.get("source"), "answers": answering.get(id), "certificate": certs.get(id),
                    "deployed": attempt(lambda: deployed(s), None), "latest": latest.get(id), "deploys": bool(s.get("script")),
                } for id, s in sites.items()],
            }))
            if now and every("minute", 60):
                traffic = now["network"]["in"] + now["network"]["out"]
                history = [*history, [int(time.time() * 1000), now["cpu"], round(100 * now["memory"]["used"] / now["memory"]["total"], 1), traffic]][-DAY:]
                write("history.json", json.dumps(history))
                for id, s in sites.items():
                    logs = run("docker", "logs", "--tail", "200", "--timestamps", s["container"])
                    lines = sorted((logs.stdout + logs.stderr).splitlines())  # each starts with the time
                    write(f"container-{id}.log", "\n".join(re.sub(r"\x1b\[[\d;?]*[A-Za-z]", "", line)[:2000] for line in lines[-200:]) + "\n")
            if once:
                return
            time.sleep(max(1, EVERY - (time.monotonic() - started)))


main()
