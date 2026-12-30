"""Measure installed Java, Kotlin and .NET callers, one process per route and load order."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import shutil
import statistics
import subprocess
import sys
import tempfile

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
sys.dont_write_bytecode = True
sys.path.insert(0,str(ROOT))
from native.control import install

def read(path):
    return json.loads(path.read_text())


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def parse(text):
    result = {}
    for line in text.strip().splitlines():
        key,*fields = line.split()
        fields = list(map(int,fields))
        if key in ("one","all","effects"):
            result.setdefault(key,[]).append(fields)
        elif key in result:
            raise ValueError("duplicate observation")
        else:
            result[key]=fields
    return result


def execute(*command,cwd,env=None):
    return subprocess.check_output(command,cwd=cwd,env=env,text=True,timeout=240)


def build(folder,route):
    java = Path(os.environ["JAVA_HOME"])/"bin"
    kotlin = Path(os.environ["KOTLIN_HOME"])
    dotnet = os.environ.get("DOTNET","dotnet")
    packages = Path(os.environ.get("NATIVE_PACKAGES",ROOT/"native/packages"))
    jvm = Path(os.environ.get("JVM_PACKAGES",ROOT/"jvm/packages"))/route
    net = Path(os.environ.get("DOTNET_PACKAGES",ROOT/"dotnet/packages"))/route
    sources = read(ROOT/f"jvm/evidence/{route}.json")
    feeds = read(ROOT/"dotnet/evidence/feeds.json")[route]
    jar = jvm/f"probe-{route}-0.1.0.jar"
    lib = kotlin/"lib/kotlin-stdlib.jar"
    nuget = net/"VoGraph.0.1.0.nupkg"
    if (sha(jar)!=sources["artifacts"][jar.name] or sha(lib)!=sources["stdlib"] or sha(nuget)!=feeds["nupkg"]):
        raise ValueError("changed managed package")
    install(route,packages/(route+"1"),folder/"native")
    sdk = folder/"native/package"
    cp = f"{jar}:{lib}"
    execute(java/"javac","--release","22","-cp",cp,"-d","java",HERE/"Blocks.java",HERE/"JavaRead.java",cwd=folder)
    execute(kotlin/"bin/kotlinc","-jvm-target","22","-no-stdlib","-no-reflect","-cp","java:"+cp,
            "-d","kt",HERE/"KotlinRead.kt",cwd=folder)
    dest = folder/"caller"
    dest.mkdir()
    shutil.copy(ROOT/"dotnet/caller/Caller.csproj",dest)
    shutil.copy(HERE/"NetRead.cs",dest)
    (folder/"feed").mkdir()
    shutil.copy(nuget,folder/"feed")
    (dest/"nuget.config").write_text('<configuration><packageSources><clear/><add key="local" value="../feed"/></packageSources></configuration>')
    env = dict(os.environ,DOTNET_CLI_HOME=str(folder/"home"),NUGET_PACKAGES=str(folder/"cache"),
               DOTNET_CLI_TELEMETRY_OPTOUT="1",DOTNET_NOLOGO="1",DOTNET_PROCESSOR_COUNT="2",MSBUILDDISABLENODEREUSE="1")
    execute(dotnet,"build","-c","Release","--disable-build-servers","-v","q",cwd=dest,env=env)
    output=dest/"bin/Release/net8.0"
    if sha(output/"VoGraph.dll")!=feeds["assembly"]:
        raise ValueError("unexpected assembly")
    rows=[]
    for host,main in [("java","JavaRead"),("kotlin","KotlinReadKt"),("dotnet",None)]:
        for order in ["copies,views","views,copies"]:
            if main:
                data=execute(java/"java","-XX:ActiveProcessorCount=2","-Xmx512m","--enable-native-access=ALL-UNNAMED",
                             "-Dvo.sdk="+str(sdk),"-Dvo.first="+order.split(",")[0],"-cp","java:kt:"+cp,main,cwd=folder)
            else:
                data=execute(dotnet,output/"Caller.dll",sdk,order,cwd=dest,env=env)
            rows.append(dict(host=host,order=order,**parse(data)))
            print(route,host,order,rows[-1]["final"],flush=True)
    return dict(route=route,jar=sha(jar),stdlib=sha(lib),nuget=sha(nuget),assembly=feeds["assembly"],
                sdk=sha(packages/(route+"1")/"sdk.tgz"),runtime=sha(packages/"runtime.tgz"),runs=rows)


def validate(row):
    if row["final"] != [0,0,56,0]:
        raise ValueError("owner, handle, pass or allocation count")
    for group in ("one","all","effects"):
        if len(row[group])!=6 or any(len(r)!=3 or min(r)<0 for r in row[group]):
            raise ValueError("incomplete read batches")
    for field in ("first","open","root","release","close"):
        if len(row[field])!=1 or row[field][0]<0:
            raise ValueError("lifecycle sample")
    for field in ("before","held","loaded","empty","after"):
        if len(row[field])!=2 or min(row[field])<=0:
            raise ValueError("invalid memory sample")


def report(records):
    lines = ["# Managed reads of a 128-leaf tree","",
        "Times are medians in microseconds per read across six batches. Each batch rotates the order of copying the input through Lean, taking a snapshot of a live root and borrowing children from that root. Each borrow includes the child snapshot and disposal. A single read must return 127. A scan must total 8,128.","",
        "| Route | Client | First library | One, copy | One, snapshot | One, child | All, copy | All, snapshot | All, children |",
        "| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |"]
    memory=[]
    for route,record in records.items():
        sdk=read(ROOT/f"native/evidence/{route}/release.json")
        jvm=read(ROOT/f"jvm/evidence/{route}.json")
        feed=read(ROOT/"dotnet/evidence/feeds.json")[route]
        if (record["route"]!=route or record["sdk"]!=sdk["archive"] or record["runtime"]!=sdk["runtimeArchive"]
                or record["jar"]!=jvm["artifacts"][f"probe-{route}-0.1.0.jar"] or record["stdlib"]!=jvm["stdlib"]
                or record["nuget"]!=feed["nupkg"] or record["assembly"]!=feed["assembly"]):
            raise ValueError("unexpected package")
        if [(r["host"],r["order"]) for r in record["runs"]] != [
                (h,o) for h in ["java","kotlin","dotnet"] for o in ["copies,views","views,copies"]]:
            raise ValueError("missing consumer")
        for r in record["runs"]:
            validate(r)
            label={"java":"Java","kotlin":"Kotlin","dotnet":".NET"}[r["host"]]
            prefix=f'| {route} | {label} | {r["order"].split(",")[0]} | '
            times=[statistics.median(v[i]/n/1000 for v in r[group]) for group,n in [("one",8),("all",2)] for i in range(3)]
            lines.append(prefix+" | ".join(f"{v:.2f}" for v in times)+" |")
            memory.append(prefix+" | ".join(f"{v/1048576:.2f}" for k in ["before","after"] for v in r[k])+" |")
    lines+=["","## Process memory","",
        "Resident memory and managed heap are in MiB before the first copy and after closing the session. Each host requests collection before sampling. The JVM can defer a collection. The process keeps its runtime and libraries loaded. These values include class loading, compilation and caches. An increase alone cannot establish a leak.","",
        "| Route | Client | First library | RSS before | Heap before | RSS after | Heap after |",
        "| --- | --- | --- | ---: | ---: | ---: | ---: |",*memory,"",
        "Each process checks the first copy and warms every case with eight reads. It runs eight single reads or two scans per timed batch. The effect batches time eight pass-backs, edits and misses per method. Each client verifies the edited sum of 8,384 and the original sum, injects an allocation failure, checks the original again and closes the owner. Zero owners, handles and copy allocations remained after release.","",
        "The [ordinary](ordinary.json) and [reviewed](reviewed.json) records store nanoseconds for each batch and lifecycle operation, plus bytes at five stages. Use these observations within a host. Shared machine load and JIT compilation affect the times. No threshold follows from these samples.",""]
    return "\n".join(lines)


if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("output",type=Path,nargs="?")
    args=parser.parse_args()
    records={}
    for route in ["ordinary","reviewed"]:
        if args.output:
            args.output.mkdir(parents=True,exist_ok=True)
            with tempfile.TemporaryDirectory(dir=args.output.resolve()) as temp:
                records[route]=build(Path(temp),route)
            (args.output/(route+".json")).write_text(json.dumps(records[route],indent=2)+"\n")
        else:
            records[route]=read(HERE/(route+".json"))
    text=report(records)
    if args.output:
        (args.output/"times.md").write_text(text)
    elif text!=(HERE/"times.md").read_text():
        raise ValueError("changed managed summary")
    print("Verified twelve installed managed sessions")
