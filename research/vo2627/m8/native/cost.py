"""Time matched native operations only after the installed caller passes."""
import json
import os
from pathlib import Path
import shutil
import statistics
import subprocess
import sys
import time
from control import HERE, require, read, write, digest, RUNTIME

hosts = ("c","cpp","rust")
def measure(root, target):
    root = root.resolve()
    result = read(root/"results.json")
    route = result["installation"]["route"]
    require(result == read(HERE/"evidence"/route/"results.json"), "unverified installation")
    pin = read(HERE/"evidence"/route/"release.json")
    for name, sha in pin["files"].items():
        require(digest(root/"package"/name) == sha, name)
    require(digest(root/"package/lib/libleanshared.so") == RUNTIME, "runtime")
    env = dict(PATH=f"{Path(shutil.which('rustc')).parent}:/usr/bin:/bin", CARGO_NET_OFFLINE="true",
               CARGO_HOME=str(root/"empty-cargo"), HOME=str(root), CARGO_BUILD_JOBS="2", LC_ALL="C")
    def run(*args):
        return subprocess.check_output(args, cwd=root, env=env, timeout=180, encoding="utf8")
    for name in ("cost.h","cost.c","cost.cpp"):
        shutil.copyfile(HERE/name,root/name)
    for lang, compiler, standard in [("c","cc","c11"),("cpp","g++","c++20")]:
        run(compiler, "-std="+standard, "-O2","-Ipackage/include","cost."+lang,
            "-Lpackage/lib","-Wl,--no-as-needed,-rpath,$ORIGIN/package/lib","-lvo_copies","-lvo_views",
            "-pthread","-o","cost-"+lang)
    (root/"src/bin").mkdir(exist_ok=True)
    shutil.copyfile(HERE/"cost.rs",root/"src/bin/cost.rs")
    run("cargo","rustc","--bin","cost","--quiet","--release","--offline","--frozen","--",
        "-L","native="+str(root/"package/lib"),"-C","link-arg=-Wl,--no-as-needed",
        "-l","dylib=vo_copies","-l","dylib=vo_views","-C","link-arg=-Wl,-rpath,$ORIGIN/package/lib")
    shutil.copy(root/"target/release/cost", root/"cost-rust")
    rows = {host:[] for host in hosts}
    for seed in range(9):
        for step in range(3):
            host = hosts[(step+seed)%3]
            started=time.monotonic_ns()
            output=run("./cost-"+host,str(seed)).splitlines()
            wall=time.monotonic_ns()-started
            require(len(output)==97 and output[0].startswith("open "),"observation count")
            rows[host].append({"process":wall,"open":int(output[0].split()[1]),
                               "samples":[list(map(int,line.split())) for line in output[1:]]})
    write(target, {"route":route,"sdk":pin["archive"],"unit":"ns","batch":8,"warmup":3,"rows":rows})

def summarize(report):
    route = report["route"]
    require(report["unit"]=="ns" and report["batch"]==8 and report["warmup"]==3,"metadata")
    require(report["sdk"]==read(HERE/"evidence"/route/"release.json")["archive"],"package identity")
    output=[]
    for host in hosts:
        processes=report["rows"][host]
        require(len(processes)==9,"process count")
        runs=[]
        for seed,row in enumerate(processes):
            require(len(row["samples"])==96 and row["process"] > row["open"] > 0,"timing")
            series=[[] for _ in range(6)]
            for i,(batch,mode,elapsed,total) in enumerate(row["samples"]):
                require((batch,mode)==(i//6,(i%6 + i//6 + seed)%6),"rotation")
                require(elapsed>0 and total==8*(64 if mode<3 else 8256),"wrong result")
                if batch>=3:
                    series[mode].append(elapsed/8000)
            runs.append([statistics.median(values) for values in series])
        cells=[]
        for column in zip(*runs):
            cells.append(f"{statistics.median(column):.2f}")
        for name,shift in (("One leaf",0),("All leaves",3)):
            best=[sum(run[shift+j]==min(run[shift:shift+3]) for run in runs) for j in range(3)]
            output.append(f"| {route} | {host} | {name} | "+" | ".join(cells[shift:shift+3])+f" | {' / '.join(map(str,best))} |")
    return output

if __name__=="__main__":
    if len(sys.argv)==3:
        measure(Path(sys.argv[1]),Path(sys.argv[2]))
        print(*summarize(read(Path(sys.argv[2]))),sep="\n")
    else:
        print("| Route | Caller | Read | Copy | Child reads | Snapshot | Fastest in 9 processes |")
        print("|---|---|---|---:|---:|---:|---:|")
        for route in ("ordinary","reviewed"):
            record=read(HERE/"evidence"/route/"times.json")
            require(record["route"]==route,"route")
            print(*summarize(record),sep="\n")
