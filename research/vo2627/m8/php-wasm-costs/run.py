"""Measure the PHP caller of one route's wasm32 package in PHP-Wasm on Node.

    python3 run.py ROUTE PACKAGE_ROOT WORK

PACKAGE_ROOT is the installed package, as ../php-wasm/install.py installs it
from the archives. WORK is a directory to write the records to. The
environment names the rest:

    NODE        the Node executable. Default node.
    PHP_WASM    the directory of the php-wasm 0.1.0 npm package.
    PROCESSES   timing processes for each way of loading. Default 9.
    LIFECYCLES  lifecycle processes for each way of loading. Default 3. The
                first of them runs four batches of 500 rounds and opens the
                widest tree four times. The others run one batch and open
                it twice.

Every measurement is a fresh Node process with one PHP-Wasm instance. The
two ways of loading take turns, process by process: both extensions named
in php.ini, then both left to dl(). Two records are written to WORK/ROUTE:
times.json with the samples of callers/timing.php, and lifecycle.json with
what callers/lifecycle.php and host.mjs read at each stage, and with one run
of callers/control.php.
"""
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import sys

HERE = Path(__file__).resolve().parent
MODES = ("startup", "dl")


def digest(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def main(route, package, work):
    if route not in ("ordinary", "reviewed"):
        raise SystemExit("ROUTE is ordinary or reviewed")
    package, root = Path(package).resolve(), Path(work).resolve() / route
    root.mkdir(parents=True)
    node = os.environ.get("NODE", "node")
    host = Path(os.environ["PHP_WASM"]).resolve()
    processes = int(os.environ.get("PROCESSES", "9"))
    lifecycles = int(os.environ.get("LIFECYCLES", "3"))

    # The package must be the recorded wasm32 one of this route, file for file.
    release = json.loads((HERE / "../php-wasm/evidence" / route / "release.json").read_text())
    for name, expected in {**release["files"], **release["runtimeFiles"]}.items():
        path = package / ("metadata/runtime.json" if name == "runtime.json" else name)
        if digest(path) != expected:
            raise SystemExit(f"{name} is not the recorded file of the {route} package")
    described = json.loads((host / "package.json").read_text())
    # The loader of PHP 8.4 for Node names its Wasm file by a digest.
    binary = re.search(r"[0-9a-f]{40}\.wasm", (host / "php8.4-node.mjs").read_text()).group(0)
    facts = {
        "node": subprocess.run([node, "--version"], capture_output=True, text=True, check=True).stdout.strip(),
        "phpWasm": f"{described['name']} {described['version']}",
        "phpBinary": {"name": binary, "sha256": digest(host / binary)},
        "package": release["archives"],
        "client": digest(HERE / "../php-wasm/client/Vo.php"),
    }

    def run(*arguments):
        done = subprocess.run([node, "--expose-gc", str(HERE / "host.mjs"), *map(str, arguments)], capture_output=True, text=True)
        if done.returncode:
            raise SystemExit(f"{' '.join(map(str, arguments))} failed with {done.returncode}:\n{done.stdout[-400:]}{done.stderr[-900:]}")
        return json.loads(done.stdout.strip().splitlines()[-1])

    times, lives = {mode: [] for mode in MODES}, {mode: [] for mode in MODES}
    for k in range(processes):
        for mode in MODES:
            times[mode].append(run("timing", route, package, mode, k))
    print(route, "timing", flush=True)
    for k in range(lifecycles):
        for mode in MODES:
            lives[mode].append(run("lifecycle", route, package, mode, *((4, 4) if k == 0 else (1, 2))))
        print(route, "lifecycle", k + 1, flush=True)
    control = run("control")
    in_order = lambda groups: [row for mode in MODES for row in groups[mode]]
    (root / "times.json").write_text(json.dumps({"host": facts, "runs": in_order(times)}) + "\n")
    (root / "lifecycle.json").write_text(json.dumps({"host": facts, "runs": in_order(lives), "control": control}, indent=1) + "\n")


if __name__ == "__main__":
    main(*sys.argv[1:])
