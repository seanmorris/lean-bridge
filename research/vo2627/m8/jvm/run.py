"""Rebuild the research JAR, install and resolve it offline, then compile independent clients."""
from pathlib import Path
import json
import os
import shutil
import subprocess
import sys
import zipfile

from verify import validate, sha

HERE = Path(__file__).resolve().parent
WORK = Path(sys.argv[1]).resolve()
JAVA = Path(os.environ["JAVA_HOME"])
KOTLIN = Path(os.environ["KOTLIN_HOME"])
MAVEN = Path(os.environ["MAVEN_HOME"])
STDLIB = KOTLIN/"lib/kotlin-stdlib.jar"
RESOLVER = str(WORK/"resolver") + ":" + str(MAVEN/"lib/*")
sys.path.insert(0, str(HERE.parent))
from native.control import install


def run(*args, cwd=WORK, fails=False):
    child = subprocess.run(args, cwd=cwd, text=True, capture_output=True)
    if (child.returncode == 0) == fails:
        raise RuntimeError(f"{args}\n{child.stdout[-1000:]}\n{child.stderr[-2400:]}")
    return child.stderr if fails else child.stdout.strip()


def build(route, sdk, folder):
    folder.mkdir()
    run("node", HERE/"generate.mjs", route, sdk, folder)
    files = lambda suffix: sorted(str(p.relative_to(folder)) for p in (folder/"src").rglob("*."+suffix))
    java, kt = files("java"), files("kt")
    run(KOTLIN/"bin/kotlinc","-jvm-target","22","-d","classes",*kt,*java,cwd=folder)
    run(JAVA/"bin/javac","--release","22","-cp",f"classes:{STDLIB}","-d","classes",*java,cwd=folder)
    classes = folder/"classes"
    name = f"probe-{route}-0.1.0"
    jar = folder/(name+".jar")
    with zipfile.ZipFile(jar,"w") as out:
        for file in sorted(classes.rglob("*")):
            if file.is_file():
                out.writestr(zipfile.ZipInfo(file.relative_to(classes).as_posix()), file.read_bytes())
    pom = folder/(name+".pom")
    pom.write_text(f"""<project>
  <modelVersion>4.0.0</modelVersion>
  <groupId>org.leanbridge</groupId>
  <artifactId>probe-{route}</artifactId>
  <version>0.1.0</version>
  <dependencies>
    <dependency>
      <groupId>org.jetbrains.kotlin</groupId>
      <artifactId>kotlin-stdlib</artifactId>
      <version>2.2.0</version>
    </dependency>
  </dependencies>
</project>
""")
    for profile,source in (("java","JavaCaller.java"),("kotlin","KotlinCaller.kt")):
        caller = (HERE/source).read_text()
        functions = json.loads((folder/"methods.json").read_text())["functions"]
        if len(set(functions)) != 31 or any("Api."+fn+"(" not in caller for fn in functions):
            raise ValueError(profile + " call inventory")
    return jar,pom,{p.name:sha(p) for p in (jar,pom,*sorted(folder.glob("*.json")))}


def client(route, profile, sdk, jar, pom, launcher):
    cwd = WORK/route/profile
    cwd.mkdir()
    repo = cwd/"repository"
    resolver = [JAVA/"bin/java","-cp",RESOLVER,"Install"]
    run(*resolver,"install",repo,route,jar,pom,STDLIB)
    repo = repo.rename(cwd/"moved")
    graph,stdlib = [Path(p) for p in run(*resolver,"resolve",repo,route).splitlines()]
    if not all(p.is_relative_to(repo) for p in (graph,stdlib)):
        raise ValueError("unexpected repository")
    if [sha(p) for p in (graph,graph.with_suffix(".pom"),stdlib)] != [sha(p) for p in (jar,pom,STDLIB)]:
        raise ValueError("installation drift")
    cp = f"{graph}:{stdlib}"
    if profile == "java":
        main = "JavaCaller"
        run(JAVA/"bin/javac","--release","22","-cp",cp,"-d","consumer",HERE/"JavaCaller.java",cwd=cwd)
    else:
        main = "KotlinCallerKt"
        run(KOTLIN/"bin/kotlinc","-jvm-target","22","-no-stdlib","-no-reflect","-cp",cp,
            "-d","consumer",HERE/"KotlinCaller.kt",cwd=cwd)
    rows = []
    for first in ("copies","views"):
        def execute(package, wrong=False):
            return run(*launcher,"--enable-native-access=ALL-UNNAMED",f"-Dvo.sdk={package}",
                       f"-Dvo.first={first}","-cp","consumer:"+cp,main,graph,cwd=cwd,fails=wrong)
        other = "reviewed" if route=="ordinary" else "ordinary"
        if "SDK digest mismatch" not in execute(WORK/("sdk-"+other)/"package", True):
            raise ValueError("wrong route must fail before loading")
        results = {}
        for line in execute(sdk).splitlines():
            key,a,b = line.split()
            results[key] = [int(a),int(b)]
        cold,warm = results.pop("timing")
        times.append([route,profile,first,cold,warm])
        rows.append({"first":first,"wrongSdkRejected":True,"suites":results})
        print(route,profile,first,results,flush=True)
    return {"runs":rows,"caller":sha(HERE/("JavaCaller.java" if profile=="java" else "KotlinCaller.kt"))}


times = []
glibc = Path(os.environ["JVM_GLIBC"])
for name,expected in json.loads((HERE/"../python/glibc239.json").read_text()).items():
    if sha(glibc/name) != expected:
        raise ValueError(name)
launcher = [glibc/"ld-linux-x86-64.so.2","--library-path",f"{glibc}:{JAVA}/lib:{JAVA}/lib/server",JAVA/"bin/java"]
run(JAVA/"bin/javac","-cp",str(MAVEN/"lib/*"),"-d","resolver",HERE/"Install.java")
archives = Path(os.environ["ARCHIVES"]).resolve()
for route in ("ordinary","reviewed"):
    install(route,archives/(route+"1"),WORK/("sdk-"+route))
for route in ("ordinary","reviewed"):
    sdk = WORK/("sdk-"+route)/"package"
    dest = WORK/route
    dest.mkdir()
    if sys.argv[2] == "install":
        hashes = json.loads((HERE/"evidence"/(route+".json")).read_text())["artifacts"]
        jar,pom = [Path(os.environ["JVM_PACKAGES"])/route/f"probe-{route}-0.1.0.{ext}" for ext in ("jar","pom")]
        if any(sha(file) != hashes[file.name] for file in (jar,pom)):
            raise ValueError("package digest mismatch")
    else:
        jar,pom,hashes = build(route,sdk,dest/"a")
        if hashes != build(route,sdk,dest/"b")[2]:
            raise ValueError("repeat build changed")
        print(route,"identical builds",hashes,flush=True)
        jar,pom = [p.rename(dest/p.name) for p in (jar,pom)]
        for name in ("a","b"):
            shutil.rmtree(dest/name)
    record = {"route":route,"sdk":sha(HERE.parent/f"native/evidence/{route}/release.json"),
              "builds":2,"artifacts":hashes,"stdlib":sha(STDLIB),
              "tools":{"jdk":sha(JAVA/"release"),"kotlin":sha(KOTLIN/"lib/kotlin-compiler.jar"),
                       "maven":sha(MAVEN/"lib/maven-core-3.9.11.jar"),"glibc":sha(HERE/"../python/glibc239.json")}}
    for profile in ("java","kotlin"):
        record[profile] = client(route,profile,sdk,jar,pom,launcher)
    validate(route,record)
    output = WORK/(route+".json")
    output.write_text(json.dumps(record,indent=2,sort_keys=True)+"\n")
    if sys.argv[2] in ("replay","install") and output.read_bytes() != (HERE/"evidence"/output.name).read_bytes():
        raise ValueError("record drift")
(WORK/"timing.json").write_text(json.dumps(times,indent=2)+"\n")
