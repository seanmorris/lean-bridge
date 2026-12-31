"""Compile external, installed consumers with no SDK search path or network."""
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
from control import HERE, BASE, require, digest, read, write

root = Path(sys.argv[1]).resolve()
sdk = root / "package"
tools = Path(shutil.which("rustc")).parent
env = dict(PATH=f"{tools}:/usr/bin:/bin", HOME=str(root), LC_ALL="C", TZ="UTC",
           CARGO_HOME=str(root / "empty-cargo"), CARGO_NET_OFFLINE="true", CARGO_BUILD_JOBS="2")
def run(*args, reject=None, **opts):
    p = subprocess.run(args, cwd=root, env=env, encoding="utf8", capture_output=True, timeout=180, **opts)
    if reject is None:
        if p.returncode:
            raise RuntimeError((args, p.returncode, p.stderr[:2000], p.stdout[:300]))
    elif p.returncode == 0 or reject not in p.stderr:
        raise RuntimeError((args, reject, p.returncode, p.stderr[:1500]))
    return p.stdout.strip()

tools_used = {}
for tool in ("cc","g++","cargo","rustc","ld"):
    path = Path(shutil.which(tool, path=env["PATH"]))
    tools_used[tool] = {"version":run(tool,"--version").splitlines()[0],"sha256":digest(path)}
admission = read(root/"admitted.json")
records = []
options = ["-Wall","-Wextra","-Werror","-pthread","-Ipackage/include"]
sources = {"copies":BASE / "m4/consumer.c", "dictionaries":BASE / "m5/consumer.c",
           "views":BASE / "m6/live/consumer.c", "together":HERE/"consumer.c", "cpp":HERE/"consumer.cpp"}
for name, path in sources.items():
    cpp = name == "cpp"
    local = name + path.suffix
    shutil.copyfile(path, root / local)
    run("g++" if cpp else "cc", "-std=c++20" if cpp else "-std=c11", "-O0" if cpp else "-O1",
        *options, "-c", local, "-o", name+".o")

(root/".cargo").mkdir()
(root/".cargo/config.toml").write_text('[source.crates-io]\nreplace-with="installed"\n[source.installed]\ndirectory="package/vendor"\n')
(root/"src").mkdir()
shutil.copyfile(HERE/"consumer.rs",root/"src/main.rs")
shutil.copyfile(HERE/"consumer.lock",root/"Cargo.lock")
(root/"Cargo.toml").write_text('[package]\nname="caller"\nversion="0.1.0"\nedition="2021"\n[dependencies]\nvo-graph={path="package/rust"}\n')
for order in (["copies","views"],["views","copies"]):
    libs = ["-lvo_"+v for v in order]
    results = {}
    for name in [*sources,"rust"]:
        if name == "rust":
            run("cargo","rustc","--frozen","--offline","--quiet","--","-L","native="+str(sdk/"lib"),
                "-C","link-arg=-Wl,--no-as-needed","-l","dylib=vo_"+order[0],"-l","dylib=vo_"+order[1],
                "-C","link-arg=-Wl,-rpath,$ORIGIN/package/lib")
            shutil.copyfile(root/"target/debug/caller", root/name)
            (root/name).chmod(0o755)
        else:
            run("g++" if name=="cpp" else "cc", name+".o","-Lpackage/lib","-pthread",
                "-Wl,--no-as-needed,-rpath,$ORIGIN/package/lib",*libs,"-o",name)
        needed = re.findall(r"Shared library: \[libvo_(\w+)\.so\]",run("readelf","-d",name))
        require(needed == order, (name,needed,order))
        deps = run("ldd", "./"+name)
        for lib in ["libvo_copies.so","libvo_views.so","libvo_graph.so","libleanshared.so"]:
            paths = [line.split("=>")[1].split()[0] for line in deps.splitlines() if line.strip().startswith(lib+" ")]
            require(len(paths)==1 and Path(paths[0]).resolve()==sdk/"lib"/lib, (name,lib,paths))
        result = json.loads(run("./"+name, *([order[0]] if name == "together" else [])))
        results[name] = result
    records.append({"needed":order, "results":results})
    print(admission["route"],order,results, flush=True)

# Reject invalid calls at the compiler boundary. Demand the specific diagnostic.
errors = {}
cpp_bad = [
    ("copy owner", "void f(View& x){ View y(x); }","deleted"),
    ("copy session", "void f(Session& s){ Session t(s); }","deleted"),
    ("wrong alias", "void f(Session& s, B b){ s.first(b); }","cannot convert"),
]
for case, code, diagnostic in cpp_bad:
    source = "#include <probe.hpp>\nusing namespace lean_bridge::probe;\n"+code+"\n"
    run("g++","-std=c++20","-Ipackage/include","-x","c++","-fsyntax-only","-",input=source,reject=diagnostic)
    errors["cpp "+case] = diagnostic
base = 'use vo_graph::*; fn main() { let s=Session::open().unwrap(); let v=s.view_tree(&Tree::Leaf{n:1u32.into()}).unwrap(); '
rust_bad = [
    ("expired borrow","let child=v.child(0).unwrap(); drop(v); drop(child);","E0505"),
    ("expired session","drop(s); drop(v);","E0505"),
    ("second move","let other=v; drop(v); drop(other);","E0382"),
    ("second transfer","v.transfer().unwrap(); v.transfer().unwrap();","E0382"),
    ("second take","let t=v.transfer().unwrap(); t.take().unwrap(); t.take().unwrap();","E0382"),
    ("foreign thread","std::thread::scope(|q| { q.spawn(move || drop(v)); });","E0277"),
    ("wrong alias","s.first(&B { item:1u32.into() }).unwrap();","E0308")
]
lib, = (root / "target/debug/deps").glob("libvo_graph-*.rlib")
for case, code, diagnostic in rust_bad:
    run("rustc","--edition=2021","--emit=metadata","--extern","vo_graph="+str(lib),
        "-Ldependency=target/debug/deps","-",input=base+code+" }",reject=diagnostic)
    errors["rust "+case] = diagnostic
write(root/"results.json", {"installation":admission, "tools":tools_used, "runs":records, "compileRejections":errors})
print("Compiler refusals",len(errors),flush=True)
