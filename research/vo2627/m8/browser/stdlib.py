"""Recompile all eight verified Std sources for the separate browser target."""
from pathlib import Path
from hashlib import sha256
import json
import subprocess
import sys

def digest(path):
    return sha256(path.read_bytes()).hexdigest()

here = Path(__file__).resolve().parent
target, emsdk = map(Path,sys.argv[1:3])
lean = Path(subprocess.check_output(["lean","--print-prefix"],text=True).strip())
root = lean/"src/lean"
modules = json.loads((here/"../wasm-std/evidence.json").read_text())["modules"]
files = {}
for name, info in sorted(modules.items()):
    src = Path(name.replace(".","/")+".lean")
    if digest(root/src) != info["source"] or digest(target/"source/src"/src) != info["source"]:
        raise ValueError("wrong Std source")
    file = Path(name+".c").absolute()
    subprocess.run([lean/"bin/lean","-j1","-c",file,src],check=True,cwd=root)
    if digest(file) != info["c"]:
        raise ValueError("wrong Std lowering")
    files[file.name] = digest(file)
for path in ["cmake/include/lean/lean.h","cmake/include/lean/config.h","cmake/lib/lean/libInit.a",
             "cmake/lib/lean/libleanrt.a","cmake/libuv/src/libuv/libuv.a"]:
    files[path] = digest(target/path)
for path in ["bin/clang","bin/wasm-ld","bin/wasm-opt","emscripten/emcc","emscripten/em++.py","emscripten/tools/link.py"]:
    files[path] = digest(emsdk/"upstream"/path)
for name in ["Portable","Corpus","Cases","Dictionaries","Live"]:
    files[name+".c"] = digest(Path(name+".c"))
files["node"] = digest(Path(subprocess.check_output(["which","node"],text=True).strip()))
files["lean"] = digest(lean/"bin/lean")
Path("build.json").write_text(json.dumps(files,sort_keys=True,indent=2)+"\n")
