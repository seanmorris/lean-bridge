"""Rebuild the Std modules imported by Portable.lean for a wasm32 link test."""
from pathlib import Path
import argparse
import hashlib
import json
import os
import re
import subprocess

HERE = Path(__file__).resolve().parent
ROOT = "Std.Data.HashMap.Basic"
EXPECTED = {"__indirect_function_table", "__memory_base", "__table_base", "malloc"}


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def run(*args, cwd):
    return subprocess.check_output(args, cwd=cwd, text=True)


def rebuild(work):
    lean, target, em = [Path(os.environ[name]).resolve() for name in ("LEAN_ROOT","WASM_TARGET","EM_UPSTREAM")]
    src = lean/"src/lean"
    compiler = lean/"bin/lean"
    clang = em/"bin/clang"
    sysroot = em/"emscripten/cache/sysroot"
    include = target/"cmake/include"
    nm = em/"bin/llvm-nm"
    linker = em/"bin/wasm-ld"
    identity = run(compiler,"--version",cwd=src).strip()
    if "4.37.1" not in identity or "6be762c4573d467cf3159beda61a8e74cc269a36" not in identity:
        raise ValueError(identity)
    modules = {}
    todo = [ROOT]
    (work/"c").mkdir()
    (work/"obj").mkdir()
    while todo:
        name = todo.pop()
        if name in modules:
            continue
        path = Path(name.replace(".","/")+".lean")
        file = src/path
        if file.read_bytes() != (target/"source/src"/path).read_bytes():
            raise ValueError("target and compiler source differ for "+name)
        output = Path("c")/(name+".c")
        obj = Path("obj")/(name+".o")
        run(compiler,"-j1","-c",work/output,path,cwd=src)
        imports = (work/output).read_text().splitlines()[2]
        if not imports.startswith("// Imports:"):
            raise ValueError("unknown Lean header")
        deps = sorted(set(re.findall(r"\bStd\.[A-Za-z0-9_.]+",imports)))
        todo.extend(deps)
        run(clang,"-target","wasm32-unknown-emscripten","--sysroot="+str(sysroot),"-fPIC","-O1","-DNDEBUG",
            "-I"+str(include),"-c",output,"-o",obj,cwd=work)
        modules[name] = dict(source=sha(file), c=sha(work/output), obj=sha(work/obj), imports=deps)
    objects = sorted(file.relative_to(work) for file in (work/"obj").glob("*.o"))
    run(linker,"-r",*objects,"-o","std.o",cwd=work)
    defined = run(nm,"--defined-only","std.o",cwd=work)
    exports = {line.split()[-1] for line in defined.splitlines() if " T " in line}
    imports = {line.split()[-1] for line in run(nm,"-u","std.o",cwd=work).splitlines() if " U " in line}
    found = {s for s in exports if s.startswith("initialize_Std_")}
    wanted = {"initialize_"+name.replace(".","_") for name in modules}
    if found != wanted or any("Std_" in s for s in imports):
        raise ValueError("incomplete Std initializer set")
    archives = {}
    remaining = set(imports)
    for name in ["libInit.a","libleanrt.a"]:
        archive = target/"cmake/lib/lean"/name
        lines = run(nm,"--extern-only","--defined-only",archive,cwd=work).splitlines()
        supplied = remaining & {line.split()[-1] for line in lines if len(line.split())==3}
        archives[name] = dict(sha256=sha(archive), symbols=sorted(supplied))
        remaining -= supplied
    if remaining != EXPECTED:
        raise ValueError(sorted(remaining))
    return dict(lean=identity, modules=modules, tools={p.name:sha(p) for p in (compiler,clang,linker,nm)},
                headers={p.name:sha(p) for p in sorted((include/"lean").glob("*.h"))},
                archives=archives, initializers=sorted(found), external=sorted(remaining),
                std=sha(work/"std.o"), unresolved=len(imports))


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("mode",choices=["check","build"])
    parser.add_argument("output",type=Path,nargs="?")
    args = parser.parse_args()
    if args.mode=="build":
        if not args.output:
            parser.error("choose an empty output path")
        args.output.mkdir()
        record = rebuild(args.output.resolve())
        (args.output/"result.json").write_text(json.dumps(record,sort_keys=True,indent=2)+"\n")
        if record != json.loads((HERE/"evidence.json").read_text()):
            raise ValueError("record drift")
    else:
        record = json.loads((HERE/"evidence.json").read_text())
    names = set(record["modules"])
    reachable, todo = set(), [ROOT]
    while todo:
        node = todo.pop()
        if node not in reachable:
            reachable.add(node)
            todo.extend(record["modules"][node]["imports"])
    symbols = set(record["external"])
    for archive in record["archives"].values():
        symbols.update(archive["symbols"])
    if (names != reachable or len(names)!=8 or len(symbols)!=89 or len(symbols)!=record["unresolved"]
            or any("Std_" in s for s in symbols) or set(record["external"])!=EXPECTED
            or sorted("initialize_"+m.replace(".","_") for m in names)!=record["initializers"]):
        raise ValueError("unexpected module graph or symbol set")
    print("8 Std initializers, 85 Lean imports and 4 platform imports. No unresolved Std symbols.")


if __name__ == "__main__":
    main()
