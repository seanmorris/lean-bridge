"""Pack the selected Perl source distribution and exercise its offline MakeMaker installation."""
from pathlib import Path
import gzip
import json
import os
import re
import shutil
import subprocess
import sys
import tarfile
import tempfile

HERE = Path(__file__).resolve().parent
sys.dont_write_bytecode = True
sys.path.insert(0, str(HERE.parent))
from native.control import admit, archive, confirm, digest, install, inventory, read, require, write

ROUTES = ("ordinary", "reviewed")
DIST = "LeanBridge-Probe-0.001"
NAME = DIST + ".tar.gz"
PERLS = tuple(f"{v}-{mode}" for v in ("5.36.3", "5.38.2") for mode in ("threaded", "unthreaded"))
EVIDENCE = HERE / "evidence"


def run(cwd, env, *args, code=0):
    cmd = subprocess.run(args, env=env, cwd=cwd, text=True, timeout=120,
                         stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    if cmd.returncode != code or cmd.stderr:
        raise RuntimeError((str(args[:3]), cmd.returncode, cmd.stdout[-450:], cmd.stderr[-1350:]))
    return cmd.stdout.strip()


def build(route, sdk, directory, packages):
    root = directory / DIST
    (root / "lib/LeanBridge").mkdir(parents=True)
    subprocess.run(["node", HERE / "generate.mjs", route, sdk, root], check=True)
    shutil.copyfile(HERE / "Makefile.PL", root / "Makefile.PL")
    files = sorted([*inventory(root), "MANIFEST"])
    (root / "MANIFEST").write_text("\n".join(files) + "\n")
    packages.mkdir(parents=True)
    path = packages / NAME
    with path.open("xb") as out, gzip.GzipFile(filename="", mode="wb", fileobj=out, mtime=0) as compressed:
        with tarfile.open(fileobj=compressed, mode="w", format=tarfile.USTAR_FORMAT) as tar:
            for name in files:
                src = root / name
                entry = tarfile.TarInfo(f"{DIST}/{name}")
                entry.size = src.stat().st_size
                entry.mtime = 1767225600
                with src.open("rb") as stream:
                    tar.addfile(entry, stream)
    native = HERE.parent / "native/evidence" / route / "release.json"
    write(packages / "release.json", dict(route=route, native=digest(native), archive=digest(path),
                                          payload=inventory(root), plan=digest(root/"route.json")))
    shutil.rmtree(directory)


def twice(route, sdk, root):
    for i in (1, 2):
        build(route, sdk, root / f"producer{i}", root / f"pass{i}" / route)
    require(inventory(root/"pass1"/route) == inventory(root/"pass2"/route), "build drift")
    print(route, "both source archives agree", digest(root/"pass1"/route/NAME), flush=True)


def release(route, path):
    spec = read(path)
    sdk = HERE.parent / "native/evidence" / route / "release.json"
    confirm(read(sdk), route)
    require(spec["route"] == route and spec["native"] == digest(sdk), "wrong SDK")
    require(set(spec["payload"]) == {"Makefile.PL", "MANIFEST", "lib/LeanBridge/Probe.pm",
             "Probe.xs", "route.json"}, "distribution contents")
    require(spec["payload"]["Makefile.PL"] == digest(HERE/"Makefile.PL"), "installer")
    require(spec["plan"] == spec["payload"]["route.json"], "plan")
    return spec


def load_client(work, sdk, dist, spec, name, first, glibc, env):
    exe = Path(os.getenv("PERL_ROOT", "/app/.toolchains/perl")) / name / "bin/perl"
    exe = exe.resolve(strict=True)
    env = dict(env, HOME=str(work), PROBE_SDK=str(sdk), PROBE_FIRST=first)
    run(work, env, "tar", "--no-same-owner", "-xzf", dist/NAME)
    source = work / DIST
    admit(source, spec["payload"])
    plans = read(HERE.parent.parent/"m3/evidence/receipts.json")
    chosen = next(v[spec["route"]] for v in plans if v["selection"] == "default"
                  and v[spec["route"]]["plan"]["generator"]["id"] == "perl")
    require(read(source/"route.json")==chosen, "M3 route")
    run(source, env, exe, "Makefile.PL", "INSTALL_BASE="+str(work/"first"))
    run(source, env, "make", "-j2")
    run(source, env, "make", "install")
    shutil.rmtree(source)
    prefix = work / "moved distribution"
    (work / "first").rename(prefix)
    lib = prefix / "lib/perl5"
    installed, = lib.glob("*/LeanBridge/Probe.pm")
    archive(installed, spec["payload"]["lib/LeanBridge/Probe.pm"])
    module, = lib.glob("*/auto/LeanBridge/Probe/Probe.so")
    table = run(work, env, "readelf", "-d", module)
    order = re.findall(r"\[libvo_(copies|views)\.so\]",table)
    require(order==[first,"views" if first=="copies" else "copies"], "link order")
    require("NODELETE" in table and "RUNPATH" not in table and "RPATH" not in table, "loader")
    clean = dict(PATH="/usr/bin:/bin", HOME=str(work), LC_ALL="C.UTF-8", LD_BIND_NOW="1")
    cmd = [exe]
    if glibc:
        cmd = [glibc / "ld-linux-x86-64.so.2", "--library-path", f"{glibc}:{sdk}/lib:{exe.parent.parent}/lib", exe]
    else:
        clean["LD_LIBRARY_PATH"] = str(sdk / "lib")
    cmd += ["-I"+str(lib)]
    info = run(work, clean, *cmd, "-MConfig", "-MLeanBridge::Probe", "-e",
        'print join("\\n",$^V,$Config{archname},$Config{useithreads}?"threaded":"unthreaded",'
        '$INC{"LeanBridge/Probe.pm"},LeanBridge::Probe::_libc())')
    version, arch, mode, pm, libc = info.splitlines()
    require(libc == ("2.39" if glibc else os.confstr("CS_GNU_LIBC_VERSION").split()[1]), "wrong client libc")
    require(name == version[1:]+"-"+mode and Path(pm) == installed, "wrong Perl installation")
    for script in ("consumer.pl", "shutdown.pl"):
        shutil.copyfile(HERE/script, work/script)
    suites = json.loads(run(work, clean, *cmd, "consumer.pl"))
    for case, code in (("return",0), ("exit",9)):
        require(run(work, clean, *cmd, "shutdown.pl", case, code=code)=="released", "shutdown")
    print(spec["route"],name,first, sum(v["checks"] for v in suites.values()), flush=True)
    return dict(first=first, suites=suites, shutdown=["return","exit"], executable=digest(exe),
                perl=name, arch=arch, order=order, libc=libc)


def main(mode, native, packages, result):
    glibc = Path(os.environ["PERL_GLIBC"]).resolve(strict=True) if os.environ.get("PERL_GLIBC") else None
    if glibc:
        for file, pin in read(HERE.parent/"python/glibc239.json").items():
            archive(glibc/file, pin)
    env = dict(PATH="/usr/bin:/bin", LC_ALL="C.UTF-8")
    for route in ROUTES:
        with tempfile.TemporaryDirectory(prefix="vo2644-perl-", dir="/var/tmp") as tmp:
            root = Path(tmp)
            install(route, native/(route+"1"), root/"sdk")
            sdk = root / "sdk/package"
            if mode in ("build","record"):
                twice(route,sdk,root)
                dist=root/"pass1"/route
                if mode=="record":
                    shutil.copytree(dist, packages/route)
            else:
                dist=packages/route
            path=dist/"release.json"
            if mode!="record":
                archive(path,digest(EVIDENCE/route/"release.json"))
            spec=release(route,path)
            admit(dist, {NAME:spec["archive"],"release.json":digest(path)})
            rows=[]
            for name in PERLS:
                for first in ("copies","views"):
                    with tempfile.TemporaryDirectory(dir=root) as scratch:
                        rows.append(load_client(Path(scratch),sdk,dist,spec,name,first,glibc,env))
            (result/route).mkdir(parents=True)
            write(result/route/"results.json",dict(route=route,release=digest(path),runs=rows,
                  cc=run(root,env,"cc","-dumpfullversion"),libc="2.39" if glibc else os.confstr("CS_GNU_LIBC_VERSION").split()[1]))
            shutil.copyfile(path,result/route/"release.json")


if __name__ == "__main__":
    main(sys.argv[1],*(Path(a).resolve() for a in sys.argv[2:]))
