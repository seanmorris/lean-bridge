"""Install the Ruby gem and the Perl distribution of one route, and measure them.

    python3 run.py ROUTE SDK_PACKAGE WORK

SDK_PACKAGE is the installed native SDK of the route, as ../native/control.py
installs it. WORK is a directory to create things in. The environment names
the rest:

    RUBIES         Ruby executables, separated by spaces. Default: ruby.
    PERL_ROOT      the directory with 5.36.3-threaded/bin/perl and the three
                   other pinned interpreters. Default /app/.toolchains/perl.
    PERL_PACKAGES  the directory with ROUTE/LeanBridge-Probe-0.001.tar.gz, the
                   distribution ../perl recorded.
    PROCESSES      timing processes for each interpreter. Default 9.
    LIFECYCLES     lifecycle processes for each interpreter. Default 3. The
                   first of them runs 4,000 rounds where the others run 1,000.

The gem is built from ../ruby/gem and installed offline into an empty
directory for each Ruby. The Perl distribution is built and installed twice
for each Perl, once with each library linked first. Every measurement is a
fresh process. Four records are written to WORK/ROUTE: ruby-times.json and
perl-times.json with the raw samples of timing.rb and timing.pl, and
ruby-lifecycle.json and perl-lifecycle.json with what lifecycle.rb,
lifecycle.pl, widest.pl and the two control scripts printed.
"""
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys

HERE = Path(__file__).resolve().parent
PERLS = ("5.36.3-unthreaded", "5.36.3-threaded", "5.38.2-unthreaded", "5.38.2-threaded")
ORDERS = ("copies", "views")
DIST = "LeanBridge-Probe-0.001"


def digest(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def run(command, env, cwd=None):
    done = subprocess.run([str(part) for part in command], env=env, cwd=cwd, capture_output=True, text=True)
    if done.returncode:
        raise SystemExit(f"{' '.join(map(str, command[:3]))} failed with {done.returncode}:\n{done.stdout[-600:]}{done.stderr[-900:]}")
    return done.stdout


def last(output):
    return json.loads(output.strip().splitlines()[-1])


def main(route, sdk, work):
    if route not in ("ordinary", "reviewed"):
        raise SystemExit("ROUTE is ordinary or reviewed")
    sdk, root = Path(sdk).resolve(), Path(work).resolve() / route
    root.mkdir(parents=True)
    processes = int(os.environ.get("PROCESSES", "9"))
    lifecycles = int(os.environ.get("LIFECYCLES", "3"))
    release = json.loads((HERE / "../native/evidence" / route / "release.json").read_text())
    identity = (sdk / "include/probe.h").read_text().split('PROBE_ID "')[1].split('"')[0]
    if identity != release["anchors"]["base"]:
        raise SystemExit("the SDK is not the verified one of this route")
    base = {"PATH": "/usr/bin:/bin", "HOME": str(root), "LC_ALL": "C.UTF-8"}

    # Ruby: one offline install of the gem for each interpreter.
    staged = root / "gem-source"
    shutil.copytree(HERE / "../ruby/gem", staged)
    ruby_times, ruby_lives, rubies = [], [], []
    for index, ruby in enumerate(os.environ.get("RUBIES", "ruby").split()):
        ruby = shutil.which(ruby) or ruby
        home = root / f"gems{index}"
        env = {**base, "GEM_HOME": str(home), "GEM_PATH": str(home)}
        run([ruby, "-S", "gem", "build", "vo_graph.gemspec"], {**env, "SOURCE_DATE_EPOCH": "315619200"}, staged)
        archive = staged / "vo_graph-0.1.0.gem"
        run([ruby, "-S", "gem", "install", "--local", "--no-document", "--ignore-dependencies", "--install-dir", home, archive], env)
        installed, = home.glob("gems/vo_graph-0.1.0/lib/vo_graph.rb")
        if digest(installed) != digest(HERE / "../ruby/gem/lib/vo_graph.rb"):
            raise SystemExit("the installed gem is not the one in ../ruby/gem")
        archive.unlink()
        version = run([ruby, "-e", "print RUBY_VERSION"], env)
        rubies.append({"ruby": version, "client": digest(installed)})
        for k in range(processes):
            order = ",".join(ORDERS if k % 2 == 0 else ORDERS[::-1])
            ruby_times.append(last(run([ruby, HERE / "timing.rb", sdk, route, k], {**env, "VO_ORDER": order})))
        for k in range(lifecycles):
            long = {"VO_THOUSANDS": "4" if k == 0 else "1"}
            ruby_lives.append(last(run([ruby, HERE / "lifecycle.rb", sdk, route], {**env, **long, "VO_ORDER": ",".join(ORDERS)})))
        control = last(run([ruby, HERE / "control.rb"], base))
        ruby_lives.append({"control": True, **control})
        print(route, "ruby", version, flush=True)
    (root / "ruby-times.json").write_text(json.dumps(ruby_times) + "\n")
    (root / "ruby-lifecycle.json").write_text(json.dumps({"installs": rubies, "runs": ruby_lives}, indent=1) + "\n")
    shutil.rmtree(staged)

    # Perl: the recorded source distribution, built against this SDK for each
    # interpreter and each link order.
    recorded = json.loads((HERE / "../perl/evidence" / route / "release.json").read_text())
    dist = Path(os.environ["PERL_PACKAGES"]).resolve() / route / (DIST + ".tar.gz")
    if digest(dist) != recorded["archive"]:
        raise SystemExit("the Perl distribution is not the recorded one of this route")
    perl_root = Path(os.environ.get("PERL_ROOT", "/app/.toolchains/perl"))
    perl_times, perl_lives, perls = [], [], []
    for name in PERLS:
        perl = (perl_root / name / "bin/perl").resolve(strict=True)
        libs = {}
        for first in ORDERS:
            build = root / "perl-build"
            build.mkdir()
            env = {**base, "PROBE_SDK": str(sdk), "PROBE_FIRST": first}
            run(["tar", "--no-same-owner", "-xzf", dist], env, build)
            prefix = root / f"perl-{name}-{first}"
            run([perl, "Makefile.PL", f"INSTALL_BASE={prefix}"], env, build / DIST)
            run(["make", "-j2"], env, build / DIST)
            run(["make", "install"], env, build / DIST)
            shutil.rmtree(build)
            libs[first] = prefix / "lib/perl5"
        clean = {**base, "LD_BIND_NOW": "1", "LD_LIBRARY_PATH": str(sdk / "lib")}
        call = lambda first, script, *arguments, **more: last(run([perl, f"-I{libs[first]}", HERE / script, *arguments], {**clean, **more}))
        perls.append({"perl": name, "distribution": recorded["archive"]})
        for k in range(processes):
            first = ORDERS[k % 2]
            perl_times.append(call(first, "timing.pl", route, k, first))
        widest = call("copies", "widest.pl")
        perl_lives.append({"widest": True, "perl": name, **widest})
        for k in range(lifecycles):
            perl_lives.append(call("copies", "lifecycle.pl", route, "copies", widest["leaves"], VO_THOUSANDS="4" if k == 0 else "1"))
        perl_lives.append({"control": True, **last(run([perl, HERE / "control.pl", widest["leaves"]], base))})
        print(route, "perl", name, flush=True)
    (root / "perl-times.json").write_text(json.dumps(perl_times) + "\n")
    (root / "perl-lifecycle.json").write_text(json.dumps({"installs": perls, "runs": perl_lives}, indent=1) + "\n")


if __name__ == "__main__":
    main(*sys.argv[1:])
