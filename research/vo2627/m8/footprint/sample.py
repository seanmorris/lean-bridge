"""Repeat validated public calls in fresh processes with untimed memory probes."""
import json
import os
from pathlib import Path
import shutil
import subprocess as sp
import sys
import tempfile

HERE = Path(__file__).resolve().parent
M = HERE.parent
sys.dont_write_bytecode = True
sys.path[:0] = [str(M), str(M/"python")]
from native.control import install, read, archive, digest, admit
from wit.install import confirm
import install as wheels


def change(text,old,new):
    if text.count(old)!=1:
        raise ValueError("caller changed at "+old)
    return text.replace(old,new)


def measure(folder,route,output):
    folder=folder.resolve()
    def run(*args):
        return sp.check_output(args,cwd=folder,text=True,timeout=180)
    def sample(host,order,file):
        r=sp.run(["./"+file,"0"],cwd=folder,capture_output=True,text=True,check=True,timeout=180)
        obs=[list(map(int,line.split())) for line in r.stderr.splitlines()]
        if [i[0] for i in obs]!=[0,1,2] or any(len(i)!=4 or i[1]<=0 for i in obs):
            raise ValueError(obs)
        if host=="wit":
            record=json.loads(r.stdout)
            if len(record["rounds"])!=9 or record["posts"]<=0:
                raise ValueError("component")
        elif len(r.stdout.splitlines())!=97:
            raise ValueError("native workload")
        output.append(dict(route=route,host=host,first=order[0],bytes=[i[1:] for i in obs]))
        print(route,host,order[0],obs[-1],flush=True)
    nat=Path(os.environ.get("NATIVE_PACKAGES",M/"native/packages"))
    overlay=Path(os.environ.get("WIT_PACKAGES",M/"wit/packages"))
    install(route,nat/(route+"1"),folder)
    release=read(M/f"wit/evidence/{route}/release.json")
    confirm(release,route,M/f"native/evidence/{route}/release.json")
    for path,key,dirName,files in [(overlay/"engine.tgz","engine","engine","distribution"),
                                   (overlay/(route+"1")/"wit.tgz","wit","wit","files")]:
        archive(path,release[key])
        run("tar","--no-same-owner","-xzf",str(path))
        admit(folder/dirName,release[files])
    run("cc","-c",HERE/"rss.c","-o","rss.o")
    shutil.copy(M/"native/cost.h",folder)
    for lang in ["c","cpp","wit"]:
        wit=lang=="wit"
        src=(M/("wit/timing.c" if wit else "native/cost."+lang)).read_text()
        start=src.index("int main(")
        src=src[:start]+('extern "C" ' if lang=="cpp" else '')+'void sample_rss(unsigned);\n'+src[start:]
        start=src.index("{",src.index("int main("))+1
        src=src[:start]+"\n  sample_rss(0);"+src[start:]
        end={"c":"VERIFY(!vo_destroy(&r));","cpp":"s.close();","wit":"EXPECT(!wit_dispose(&s));"}[lang]
        src=change(src,end,"sample_rss(1);\n  "+end+"\n  sample_rss(2);")
        (folder/("run."+("cpp" if lang=="cpp" else "c"))).write_text(src)
        if wit:
            for file in ["client.h","view-client.h","counts.h"]:
                shutil.copy(M/"wit"/file,folder)
        for order in [["copies","views"],["views","copies"]]:
            compiler=["g++","-std=c++20","run.cpp"] if lang=="cpp" else ["cc","-std=c11","run.c"]
            run(*compiler,"-O2","rss.o","-pthread","-Ipackage/include","-Iwit/include","-Iengine/include",
                "-Lpackage/lib","-Lwit/lib","-Lengine/lib","-Wl,--no-as-needed,-rpath,$ORIGIN/package/lib:$ORIGIN/wit/lib:$ORIGIN/engine/lib",
                *["-lvo_"+k for k in order],*(["-lprobe_wit","-lwasmtime"] if wit else []),"-o","test")
            sample(lang,order,"test")
    (folder/"src").mkdir()
    (folder/".cargo").mkdir()
    (folder/".cargo/config.toml").write_text('[source.crates-io]\nreplace-with="installed"\n[source.installed]\ndirectory="package/vendor"\n')
    (folder/"Cargo.toml").write_text('[package]\nname="caller"\nversion="0.1.0"\nedition="2021"\n[dependencies]\nvo-graph={path="package/rust"}\n')
    shutil.copy(M/"native/consumer.lock",folder/"Cargo.lock")
    src=change((M/"native/cost.rs").read_text(),"fn main() {",
        'extern "C" { fn sample_rss(stage:u32); }\nfn main() {\n    unsafe{sample_rss(0);}')
    src=src.rstrip()[:-1]+'    unsafe{sample_rss(1);}\n    drop(s);\n    unsafe{sample_rss(2);}\n}\n'
    (folder/"src/main.rs").write_text(src)
    for order in [["copies","views"],["views","copies"]]:
        run("cargo","rustc","--quiet","--release","--offline","--frozen","--","-L","native="+str(folder/"package/lib"),
            "-C","link-arg="+str(folder/"rss.o"),"-C","link-arg=-Wl,--no-as-needed",
            "-l","dylib=vo_"+order[0],"-l","dylib=vo_"+order[1],"-C","link-arg=-Wl,-rpath,$ORIGIN/package/lib")
        shutil.copy(folder/"target/release/caller",folder/"caller")
        sample("rust",order,"caller")


def python_samples(folder,route,version,output):
    pkg=Path(os.environ.get("PYTHON_PACKAGES",M/"python/packages"))
    wheels.validate(pkg)
    proof,_=wheels.execute(folder,pkg,route,version,False)
    glibc=Path(os.environ["PYTHON_GLIBC"])
    host=Path(os.environ.get("PY"+version,f"/app/.toolchains/python{version}/bin/python3")).resolve()
    command=[glibc/"ld-linux-x86-64.so.2","--library-path",f"{glibc}:{host.parent.parent/'lib'}",
             folder/"relocated wheel/bin/python","-I","-B","measured.py","0"]
    src=(M/"python/timing.py").read_text()
    src=change(src,"import lean_probe as p",'''import tracemalloc
tracemalloc.start()
observations=[]
def mark():
    gc.collect()
    used=tracemalloc.get_traced_memory()[0]
    with open("/proc/self/status") as f:
        rss=next(int(row.split()[1])*1024 for row in f if row.startswith("VmRSS:"))
    observations.append([rss,used])
mark()
import lean_probe as p''')
    src=change(src,"root.close()","mark()\\nroot.close()".replace("\\n","\n"))
    src=change(src,"print(json.dumps(dict(","mark()\nprint(json.dumps(dict(bytes=observations,")
    (folder/"measured.py").write_text(src)
    for first in ("copies","views"):
        result=json.loads(wheels.run(dict(PATH="/usr/bin:/bin",HOME=str(folder),LC_ALL="C.UTF-8",LEAN_PROBE_FIRST=first),
                                     folder,*command))
        if len(result["rounds"])!=9 or result["route"]!=route or result["first"]!=first:
            raise ValueError("Python workload")
        output.append(dict(host="python"+version,route=route,first=first,bytes=result["bytes"]))
        print(route,proof["python"],first,result["bytes"][-1],flush=True)


if __name__=="__main__":
    mode,target=sys.argv[1:]
    rows=[]
    for route in ("ordinary","reviewed"):
        if mode=="native":
            with tempfile.TemporaryDirectory(dir="/var/tmp") as d:
                measure(Path(d)/"install",route,rows)
        elif mode=="python":
            for v in ["311","312"]:
                with tempfile.TemporaryDirectory(dir="/var/tmp") as d:
                    python_samples(Path(d),route,v,rows)
        else:
            raise ValueError("invalid mode")
    Path(target).write_text(json.dumps(rows,indent=2)+"\n")
