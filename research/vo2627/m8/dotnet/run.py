"""Pack the client, install it offline from a local feed, and run every caller.

    python3 run.py ROUTE PACKAGE_ROOT OTHER_ROUTE_ROOT WORK

ROUTE is ordinary or reviewed. PACKAGE_ROOT and OTHER_ROUTE_ROOT are the
installed packages of this route and of the other one, each with lib, include
and metadata. WORK is a directory to create things in. DOTNET names the dotnet
executable, and UNLOAD_RUNS how often each unload script runs (default 100).

The client is packed from package/ into a local feed. The caller project
names that feed as its only package source and gets its own empty package
cache, so the restore can reach nothing else. Each caller then runs as its
own process. Two records are written:

    WORK/ROUTE.json         what the package and the client did. It names no
                            .NET version and is the same on every run.
    WORK/ROUTE-dotnet.json  the SDK and runtime used, the built assembly, and
                            how many runs ended with a signal at process exit.
"""
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys

HERE = Path(__file__).resolve().parent
SUITES = ("layout", "copies", "dictionaries", "views", "disposal", "isolation", "dedicated")
ORDERS = ("copies,views", "views,copies")
SCENARIOS = (
    "return", "disposed", "exit", "uncaught", "stack", "failfast", "throw-in-block", "error-in-block",
    "exit-in-block", "stack-in-block", "signal-in-block", "unguarded-throw",
)
FEED = """<?xml version="1.0" encoding="utf-8"?>
<configuration>
  <packageSources>
    <clear />
    <add key="local" value="../feed" />
  </packageSources>
</configuration>
"""


def digest(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def main(route, package, other_route, work):
    if route not in ("ordinary", "reviewed"):
        raise SystemExit("ROUTE is ordinary or reviewed")
    package, other_route = Path(package).resolve(), Path(other_route).resolve()
    root = Path(work).resolve() / route
    dotnet = os.environ.get("DOTNET", "dotnet")
    # A private home and package cache: nothing comes from an earlier restore.
    env = {
        **os.environ, "DOTNET_CLI_TELEMETRY_OPTOUT": "1", "DOTNET_NOLOGO": "1", "DOTNET_SKIP_FIRST_TIME_EXPERIENCE": "1",
        "DOTNET_CLI_HOME": str(root / "home"), "NUGET_PACKAGES": str(root / "packages"), "MSBUILDDISABLENODEREUSE": "1",
    }
    env.pop("VO_ORDER", None)
    shutil.copytree(HERE / "caller", root / "caller")
    (root / "caller/nuget.config").write_text(FEED)

    def build(*arguments):
        done = subprocess.run([dotnet, *arguments, "-c", "Release", "--nologo", "-v", "q"], env=env, capture_output=True, text=True)
        # Warnings are errors in both projects, so any diagnostic fails the run.
        if done.returncode or "warning" in done.stdout:
            raise SystemExit(f"dotnet {arguments[0]} failed:\n{done.stdout[-2000:]}{done.stderr[-500:]}")

    expected = json.loads((HERE/"evidence/feeds.json").read_text())[route]
    if os.environ.get("VO_NUGET_ARCHIVES"):
        source = Path(os.environ["VO_NUGET_ARCHIVES"])/route/"VoGraph.0.1.0.nupkg"
        if digest(source) != expected["nupkg"]:
            raise SystemExit("NuGet archive digest mismatch")
        (root/"feed").mkdir()
        shutil.copy(source, root/"feed")
    else:
        shutil.copytree(HERE / "package", root / "package")
        build("pack", str(root / "package/VoGraph.csproj"), "-o", str(root / "feed"))
    build("build", str(root / "caller/Caller.csproj"))
    caller = root / "caller/bin/Release/net8.0/Caller.dll"
    # The assembly the caller runs is the one the restore took out of the package.
    restored = root / "packages/vograph/0.1.0/lib/net8.0/VoGraph.dll"
    if digest(restored) != expected["assembly"]:
        raise SystemExit("unexpected VoGraph assembly")
    if digest(restored) != digest(caller.parent / "VoGraph.dll"):
        raise SystemExit("the caller does not run the restored assembly")
    if sorted(path.name for path in (root / "packages").iterdir()) != ["vograph"]:
        raise SystemExit("the restore fetched something besides the local package")

    def run(arguments, order=None):
        done = subprocess.run([dotnet, str(caller), *arguments], env={**env, **({"VO_ORDER": order} if order else {})},
                              capture_output=True, text=True, cwd=root)
        lines = [line for line in done.stdout.splitlines() if line.startswith("{")]
        try:
            report = json.loads(lines[-1]) if lines else None
        except json.JSONDecodeError:
            report = None
        return {"exit": done.returncode if done.returncode >= 0 else None,
                "signal": -done.returncode if done.returncode < 0 else None, "report": report, "stderr": done.stderr}

    suites = {}
    runtime = None
    for suite in SUITES:
        reports = []
        for order in ORDERS:
            result = run([suite, str(package), str(other_route)], order)
            if result["exit"] != 0 or not result["report"]:
                raise SystemExit(f"{suite} ({order}) failed with {result['exit']}, {result['signal']}: {result['stderr'][:600]}")
            runtime = result["report"].pop("dotnet")
            reports.append(result["report"])
        # The load order may change nothing but its own name in the report.
        plain = [{key: value for key, value in report.items() if key != "order"} for report in reports]
        if plain[0] != plain[1]:
            raise SystemExit(f"{suite} differs between the two load orders")
        suites[suite] = {**plain[0], "orders": [report["order"] for report in reports]}

    faults = {}
    for scenario in SCENARIOS:
        result = run(["faults", str(package), scenario])
        first = result["stderr"].lstrip().split("\n")[0]
        # How .NET itself announced the end, without the message that follows.
        ended = next((kind for kind in ("Unhandled exception", "Stack overflow", "Process terminated") if first.startswith(kind)), None)
        faults[scenario] = {"exit": result["exit"], "signal": result["signal"], "announced": ended, **(result["report"] or {"shutdown": None})}

    identities = {}
    for header, name in (("probe.h", "PROBE_ID"), ("views.h", "VO_COMPONENT")):
        text = (package / "include" / header).read_text()
        identities[name] = text.split(f'{name} "')[1].split('"')[0]
    read = (
        "include/probe-graph-types.h", "include/probe-graph.h", "include/probe.h", "include/views.h", "metadata/sizes.txt",
        "lib/libleanshared.so", "lib/libvo_copies.so", "lib/libvo_graph.so", "lib/libvo_views.so",
    )
    sources = {str(path.relative_to(HERE)): digest(path) for directory in ("package", "caller") for path in sorted((HERE / directory).iterdir())}
    record = {
        "route": route, "identities": identities, "package": {name: digest(package / name) for name in read},
        "client": {"restoredFrom": str(restored.relative_to(root)), "sources": sources}, "suites": suites, "faults": faults,
    }
    (Path(work) / f"{route}.json").write_text(json.dumps(record, indent=2) + "\n")

    # Unloading. Both scripts end normally. Count the runs that a signal ended,
    # one run of each in turn so that machine load falls on both alike.
    runs = int(os.environ.get("UNLOAD_RUNS", "100"))
    signals = {"client": 0, "freeing": 0}
    mapped = {}
    for _ in range(runs):
        for mode in signals:
            result = run(["unload", str(package), mode])
            if result["signal"]:
                signals[mode] += 1
            elif result["exit"] != 0:
                raise SystemExit(f"unload {mode} failed with exit {result['exit']}: {result['stderr'][:300]}")
            if result["report"]:
                mapped[mode] = result["report"]["mappedAfter"]
    version = subprocess.run([dotnet, "--version"], env=env, capture_output=True, text=True).stdout.strip()
    builds = {
        "route": route, "sdk": version, "runtime": runtime, "assembly": digest(restored),
        "unload": {"runsEach": runs, "endedWithASignal": signals, "stillMappedAtExit": mapped},
    }
    (Path(work) / f"{route}-dotnet.json").write_text(json.dumps(builds, indent=2) + "\n")
    total = sum(suites[suite]["checks"] for suite in ("copies", "dictionaries", "views"))
    print(route, json.dumps({"checks": total, "sdk": version, "unloadSignals": signals}))


if __name__ == "__main__":
    main(*sys.argv[1:])
