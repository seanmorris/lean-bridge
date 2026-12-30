"""Build deterministic diagnostic wheels using only a verified native SDK."""
import base64
import hashlib
import json
import shutil
import subprocess
import sys
import zipfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.dont_write_bytecode = True
sys.path.insert(0, str(HERE.parent))
from native.control import install, digest, read, write, require, inventory

TYPING = "typing_extensions-4.16.0-py3-none-any.whl"
TYPING_HASH = "481caa481374e813c1b176ada14e97f1f67a4539ce9cfeb3f350d78d6370c2e8"
TAG = "py3-none-linux_x86_64"
RUNTIME = f"lean_probe_runtime-4.37.1-{TAG}.whl"


def wheel(directory, output, package, version, deps=()):
    prefix = f"{package}-{version}"
    info = f"{prefix}.dist-info"
    meta = directory / info
    meta.mkdir()
    (meta / "WHEEL").write_text("Wheel-Version: 1.0\nGenerator: vo2644\nRoot-Is-Purelib: false\n"
                               f"Tag: {TAG}\n")
    (meta / "METADATA").write_text("Metadata-Version: 2.1\n"
                                  f"Name: {package.replace('_','-')}\nVersion: {version}\n"
                                  "Requires-Python: >=3.11,<3.13\n"
                                  + "".join(f"Requires-Dist: {d}\n" for d in deps))
    record = []
    for name, pin in inventory(directory).items():
        value = base64.urlsafe_b64encode(bytes.fromhex(pin)).rstrip(b"=").decode()
        record.append(f"{name},sha256={value},{(directory/name).stat().st_size}\n")
    (meta / "RECORD").write_text("".join(record) + info + "/RECORD,,\n")
    output.mkdir(parents=True, exist_ok=True)
    path = output / (prefix + "-" + TAG + ".whl")
    with zipfile.ZipFile(path, "x") as z:
        for entry in sorted(directory.rglob("*")):
            if entry.is_file():
                member = zipfile.ZipInfo(entry.relative_to(directory).as_posix(), (2026, 1, 1, 0, 0, 0))
                member.external_attr = 0o100644 << 16
                member.compress_type = zipfile.ZIP_DEFLATED
                member._compresslevel = 1
                with entry.open("rb") as src, z.open(member, "w") as dest:
                    shutil.copyfileobj(src, dest, 1 << 20)
    return path


def build(route, sdkroot, directory, output, runtime):
    source = sdkroot / (route + "1")
    receipt = HERE.parent / "native/evidence" / route / "release.json"
    require((source / "release.json").read_bytes() == receipt.read_bytes(), "SDK receipt")
    release = read(receipt)
    install(route, source, directory)
    sdk = directory / "package"
    if runtime:
        shared = directory / "shared/lean_probe_runtime"
        shared.mkdir(parents=True)
        (shared / "__init__.py").write_text('"""Private Lean 4.37.1 runtime for the M8 fixture."""\n')
        (sdk / "lib/libleanshared.so").rename(shared / "libleanshared.so")
        wheel(shared.parent, output, "lean_probe_runtime", "4.37.1")
    main = directory / "binding/lean_probe"
    main.mkdir(parents=True)
    subprocess.run(["node", HERE/"generate.mjs", route, sdk, main], check=True)
    for src in ("guard", "assets", "views"):
        name = "views" if src == "views" else "_" + src
        shutil.copyfile(HERE/(src + ".py"), main/(name + ".py"))
    shutil.copyfile(HERE / "views.pyi", main / "views.pyi")
    files = {Path(name).name: pin for name, pin in release["files"].items() if name.startswith("lib/")}
    for name in files:
        shutil.copyfile(sdk / "lib" / name, main / name)
    files["libleanshared.so"] = release["anchors"]["runtime"]
    contract = dict(route=route, base=release["anchors"]["base"], views=release["anchors"]["views"],
                    model=read(main/"model.json"), plan=digest(main/"route.json"), libraries=files)
    (main / "model.json").unlink()
    write(main / "contract.json", contract)
    path = wheel(main.parent, output, "lean_probe", "1.0.0+" + route,
                 ["lean-probe-runtime==4.37.1", 'typing-extensions>=4.6,<5; python_version < "3.12"'])
    record = dict(route=route, native=digest(receipt), plan=contract["plan"],
                  wheel=path.name, python=digest(path), runtime=digest(output / RUNTIME),
                  typing=TYPING_HASH, payload=inventory(main))
    write(output / (route + ".json"), record)
    print(route, record["python"], flush=True)


def produce(root, sdkroot, typing):
    require(typing.name == TYPING and digest(typing) == TYPING_HASH, "typing dependency")
    root.mkdir()
    for i in (1, 2):
        destination = root / f"pass{i}"
        for route in ("ordinary", "reviewed"):
            builddir = root / f"build-{route}-{i}"
            build(route, sdkroot, builddir, destination, route == "ordinary")
            shutil.rmtree(builddir)
        shutil.copyfile(typing, destination / TYPING)
    require(inventory(root / "pass1") == inventory(root / "pass2"), "build drift")
    (root / "pass1").rename(root / "packages")
    shutil.rmtree(root / "pass2")
    print("Both clean builds agree. Producer directories removed.", flush=True)


if __name__ == "__main__":
    produce(*(Path(arg).resolve() for arg in sys.argv[1:]))
