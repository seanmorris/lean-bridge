"""Render installed evidence independently by capability and route."""
from collections import Counter
import csv
import hashlib
import io
import json
from pathlib import Path
import sys

sys.dont_write_bytecode = True
import php_package
from node.verify import validate as validate_node
from wit.verify import validate_results
from python.verify import validate_result as python_result
from perl.verify import validate as perl_result
from jvm.verify import validate as jvm_result
from browser.verify import validate as browser_results, ROLES

ROOT = Path(__file__).resolve().parent
LABEL = {"node-javascript":"Node.js", "node-typescript":"TypeScript", "browser-javascript":"Browser JavaScript",
         "browser-react":"React", "browser-worker":"Dedicated worker","c":"C11","cpp":"C++20","rust":"Rust",
         "php-native":"PHP native (FFI)","php-wasm":"PHP-Wasm","dotnet":".NET","java":"Java","kotlin":"Kotlin",
         "ruby":"Ruby","perl":"Perl","python":"Python","wit-wasi":"WIT/WASI"}
CAPS = ("Copies","Dictionaries","Live Views")
PROFILES = json.loads((ROOT/"../../vo2662/evidence/profiles.json").read_text())["profiles"]
if set(LABEL) != {p["id"] for p in PROFILES} or len(LABEL) != 17:
    raise ValueError("profile inventory")
def read(path):
    return json.loads((ROOT/path).read_text())
def digest(path):
    return hashlib.sha256((ROOT/path).read_bytes()).hexdigest()
def observe(profile, route, capability):
    status, source, record, package, replay = "Open", "", "", "", ""
    detail = "An installed caller on this route still needs to exercise this capability."
    if profile in ("c","cpp","rust"):
        source = f"native/evidence/{route}/results.json"
        record = f"native/evidence/{route}/release.json"
        tests = read(source)
        package = read(record)["archive"]
        if tests["installation"]["sdk"] != package or len(tests["runs"]) != 2:
            raise ValueError(source)
        kind = ["copies","dictionaries","views"][CAPS.index(capability)] if profile=="c" else profile
        values = [order["results"][kind] for order in tests["runs"]]
        if values[0] != values[1] or values[0]["host"] != profile:
            raise ValueError("different native results")
        value = values[0]
        status = "Native"
        replay = "bash native/run.sh install"
        scope = "in this suite" if profile=="c" else "across all three capabilities"
        detail = (f'{value["checks"]} checks {scope} per library order, including {value["rejected"]} rejections. '
                  'Both load orders shared one Lean runtime. See the native timing and recovery evidence for this workload.')
    elif profile in ("node-javascript","node-typescript"):
        source = f"node/evidence/{route}/results.json"
        record = f"../m6/live/evidence/{route}/release.json"
        tests = read(source)
        installed = validate_node(route, tests)
        kind = ("copies", "dictionaries", "views")[CAPS.index(capability)]
        js = profile == "node-javascript"
        value = tests["observed"][0 if js else 2]["suites"][kind]
        status = "Node"
        package = " ".join(installed["archive"][name] for name in ("copy","views","runtime"))
        replay = "bash node/run.sh install"
        detail = (f'{value["checks"]} checks per import order in a relocated offline installation. '
                  'Both import orders used the same copy and View packages. ')
        if "rejected" in value:
            detail += f'{value["rejected"]} expected refusals. '
        if not js:
            errors = installed["expectedErrors"][CAPS.index(capability)]
            detail += f'Strict TypeScript also rejected {errors} invalid uses at compile time. '
        if kind == "views":
            detail += "The private View process exited after cleanup. Allocation and callback failures were recoverable."
        detail = detail.strip()
    elif profile in ROLES:
        source = f"browser/evidence/{route}/results.json"
        record = f"browser/evidence/{route}/release.json"
        release, tests = read(record), read(source)
        browser_results(route, release, tests)
        role = ROLES[profile]
        kind = ("copies","dictionaries","views")[CAPS.index(capability)]
        value = tests[0]["profiles"][role][kind]
        count = value["checks"] + (value["rejected"] if kind=="views" else 0)
        status = "Browser"
        package = " ".join((release["archive"], release["wasm"]))
        replay = "bash browser/run.sh install"
        detail = (f'{count} checks per engine, including {value["rejected"]} refusals. '
                  'Chromium, Firefox and WebKit ran the installed wasm32 package. ')
        if kind == "dictionaries":
            detail += "Getters stayed idle. Browser reflection can invoke Proxy traps."
        if kind == "views":
            detail += "All seven View sites ran. Final live handle, owner and copy allocation counts were zero."
        if role == "react":
            detail += " React closed the previous session on remount."
        if role == "worker":
            detail += " A new worker started after termination with an open root."
        detail = detail.strip()
    elif profile == "php-wasm":
        source = f"php-wasm/evidence/{route}.json"
        record = f"php-wasm/evidence/{route}/release.json"
        release, tests = read(record), read(source)
        files = {k:v for k,v in (release["files"] | release["runtimeFiles"]).items() if k.startswith(("lib/", "include/"))}
        kind = ("copies", "dictionaries", "views")[CAPS.index(capability)]
        suite = tests["suites"][kind]
        if (release["route"] != route or tests["route"] != route or tests["wordBits"] != 32 or
                files != tests["package"] or tests["identities"] != {k:v["to"] for k,v in release["identities"].items()} or
                len(tests["loading"]) != 8 or len(tests["faults"]) != 12 or
                suite["runs"] != ["startup strict","startup weak","lazy strict","lazy weak"] or suite["live"] != 0 or
                (suite["checks"],suite["rejected"]) != {"copies":(624,90),"dictionaries":(180,29),"views":(1025,232)}[kind]):
            raise ValueError("PHP-Wasm installation")
        browser = f"php-wasm-browser/evidence/{route}"
        host = read(browser+"-host.json")
        independent = read(f"php-wasm-browser/replay/{route}.json")
        if independent["suites"] != tests["suites"] or independent["package"] != tests["package"]:
            raise ValueError("independent Chromium result or package mismatch")
        if (digest(source) != digest(browser+".json") or host["route"] != route or
                host["browser"]["name"] != "chromium" or not host["browser"]["headless"] or
                not host["browser"]["secureContext"] or host["insecureOrigin"]["secureContext"] or
                host["phpBinary"] != read(f"php-wasm/evidence/{route}-host.json")["phpBinary"]):
            raise ValueError("PHP-Wasm browser coverage")
        status = "PHP-Wasm"
        package = " ".join(release["archives"][k] for k in ("sdk.tgz","runtime.tgz"))
        replay = "bash php-wasm/run.sh replay && bash php-wasm-browser/run.sh replay"
        detail = (f'{suite["checks"]:,} checks including {suite["rejected"]} refusals. PHP 8.4.1 on wasm32 in Node.js and headless Chromium, '
                  'strict and weak callers, startup and lazy loading. Use a secure browser context. ')
        detail += ("Load extensions before a visit. After runaway recursion, refresh failed or the harness skipped it. Retire the instance."
                   if kind == "views" else "Use decimal strings above 2,147,483,647.")

    elif profile in ("dotnet", "java", "kotlin"):
        native = f"native/evidence/{route}/release.json"
        sdk = read(native)
        kind = ("copies", "dictionaries", "views")[CAPS.index(capability)]
        status = "Native"
        if profile == "dotnet":
            source = f"dotnet/evidence/{route}.json"
            record = "dotnet/evidence/feeds.json"
            result = read(source)
            build = read(f"dotnet/evidence/{route}-dotnet.json")
            feed = read(record)[route]
            suite = result["suites"][kind]
            checks, refused = suite["checks"], suite["rejected"]
            if (result["route"] != route or build["route"] != route or
                    build["assembly"] != feed["assembly"] or
                    result["identities"] != {"PROBE_ID":sdk["anchors"]["base"],"VO_COMPONENT":sdk["anchors"]["views"]} or
                    result["package"]["lib/libleanshared.so"] != sdk["anchors"]["runtime"] or
                    suite["orders"] != ["copies,views","views,copies"] or
                    (checks,refused) != {"copies":(645,93),"dictionaries":(166,31),"views":(1003,225)}[kind]):
                raise ValueError(".NET results")
            packages = [feed["nupkg"], feed["assembly"]]
            replay = "bash dotnet/run.sh install"
            scope = "NuGet, .NET 8.0.30. Dispose on the opening thread before process exit."
        else:
            source = f"jvm/evidence/{route}.json"
            record = native
            result = jvm_result(route, read(source))
            checks, refused = result[profile]["runs"][0]["suites"][kind]
            packages = [result["artifacts"][f"probe-{route}-0.1.0.{suffix}"] for suffix in ("jar","pom")]
            packages.append(result["stdlib"])
            replay = "bash jvm/run.sh install"
            language = "Kotlin 2.2.0" if profile == "kotlin" else "Java"
            scope = f"{language} on JDK 22.0.2, glibc 2.39. Keep Views on the opening thread."
        package = " ".join([*packages, sdk["archive"], sdk["runtimeArchive"]])
        detail = (f"{checks:,} checks per library order, including {refused} refusals. " + scope)
    elif profile in ("perl", "ruby"):
        native = f"native/evidence/{route}/release.json"
        sdk = read(native)
        kind = ("copies", "dictionaries", "views")[CAPS.index(capability)]
        status = "Native"
        if profile == "perl":
            source = f"perl/evidence/{route}/results.json"
            record = f"perl/evidence/{route}/release.json"
            value = perl_result(route, read(source))[kind]
            packages = [read(record)["archive"]]
            replay = "bash perl/run.sh install"
            scope = "Perl 5.36.3 and 5.38.2, threaded and unthreaded, glibc 2.39. "
            limit = "These compatibility targets require the opening interpreter."
        else:
            source = f"ruby/evidence/{route}.json"
            record = "ruby/evidence/archive-replays.json"
            results, builds = read(source), read(f"ruby/evidence/{route}-ruby.json")
            proof = read(record)[route]
            if (proof["sdk"] != digest(native) or proof["results"] != digest(source) or
                    [run["glibc"] for run in proof["replays"]] != ["2.36", "2.39"]):
                raise ValueError("Ruby replay identity")
            for run in proof["replays"]:
                if (any(run[key] != builds[key] for key in ("route", "ruby", "sameOn", "fiddle",
                        "otherFiddle", "gemArchive", "otherGemArchive")) or
                        run["unload"]["runsEach"] <= 0 or run["unload"]["endedWithASignal"]["client"]):
                    raise ValueError("Ruby replay drift")
            value = results["suites"][kind]
            counts = {"copies": (633,92), "dictionaries": (173,32), "views": (1091,247)}
            if (results["route"] != route or builds["route"] != route or
                    results["identities"] != {"PROBE_ID": sdk["anchors"]["base"], "VO_COMPONENT": sdk["anchors"]["views"]} or
                    results["package"]["lib/libleanshared.so"] != sdk["anchors"]["runtime"] or
                    (builds["ruby"], builds["sameOn"]) != ("3.3.12", "3.1.2") or
                    builds["unload"]["endedWithASignal"]["client"] != 0 or
                    value["orders"] != ["copies,views", "views,copies"] or
                    (value["checks"], value["rejected"]) != counts[kind]):
                raise ValueError("Ruby installation mismatch")
            packages = [builds["gemArchive"], builds["otherGemArchive"]]
            replay = "RUBY=/app/.toolchains/ruby33/bin/ruby RUBY_OTHER=/usr/bin/ruby bash ruby/run.sh replay"
            scope = "Ruby 3.3.12 and 3.1.2 through Fiddle on glibc 2.39. "
            limit = ("Use one route per process and keep libraries mapped. "
                     "View tokens rely on the Linux x86-64 calling convention.")
        package = " ".join([*packages, sdk["archive"], sdk["runtimeArchive"]])
        detail = (scope + f'{value["checks"]:,} checks per library order, '
                  f'including {value["rejected"]} refusals. ' + limit)
    elif profile == "python":
        source = f"python/evidence/{route}/results.json"
        record = f"python/evidence/{route}/release.json"
        release = read(record)
        suites = python_result(route, read(source))
        value = suites[("copies", "dictionaries", "views")[CAPS.index(capability)]]
        status = "Native"
        package = " ".join((release["python"], release["runtime"], release["typing"]))
        replay = "bash python/run.sh install"
        detail = (f'CPython 3.11.16 and 3.12.14 with glibc 2.39. '
                  f'{value["checks"]} checks per library order, including {value["rejected"]} refusals. '
                  'Use the main thread of the main interpreter. The glibc 2.36 replay was diagnostic.')
    elif profile == "wit-wasi":
        source = f"wit/evidence/{route}/results.json"
        record = f"wit/evidence/{route}/release.json"
        native = f"native/evidence/{route}/release.json"
        tests, release, sdk = read(source), read(record), read(native)
        if (tests["route"] != route or release["route"] != route or
                tests["release"] != digest(record) or release["native"] != digest(native)):
            raise ValueError("WIT route or release mismatch")
        results = validate_results(tests)
        suite = results[("copies","dictionaries","views")[CAPS.index(capability)]]
        status = "Wasmtime"
        package = " ".join((release["wit"],release["engine"],sdk["archive"],sdk["runtimeArchive"]))
        replay = "bash wit/run.sh install"
        detail = (f'Wasmtime {release["wasmtime"]} on Linux with native Lean imports. '
                  f'{suite["checks"]:,} checks per library order, including {suite["rejected"]} refusals. '
                  f'The main session recorded {suite["posts"]:,} post-return checks and {suite["traps"]} traps. '
                  'Every call used a fresh store. The separate arena caller checked indices, cycles, sharing and shutdown.')
    elif profile == "php-native":
        record = f"native/evidence/{route}/release.json"
        source = f"php/evidence/ffi/{route}.json"
        release, tests = read(record), read(source)
        php_package.verify(tests, release)
        package = release["archive"]
        kind = ("copies", "dictionaries", "views")[CAPS.index(capability)]
        pair = tests["suites"][kind]
        value = pair["strict"]
        if tests["route"] != route or value["suite"] != kind or value["live"] != 0 or (
            value["typedCallerWithInt"] != "refused" or pair["weak"] != dict(value, typedCallerWithInt="coerced")
        ):
            raise ValueError("PHP caller mismatch")
        status = "Native"
        replay = "bash php-install.sh"
        if tests["client"] != digest("php/ffi/Vo.php") or tests["orders"] != ["copies,views","views,copies"]:
            raise ValueError("PHP client or library order")
        detail = (f'PHP CLI with FFI ran {value["checks"]:,} checks per typing mode and order, including '
                  f'{value["rejected"]} refusals. PHP 8.5.10 and 8.2.36 agreed.')
        if kind == "views":
            faults = tests["faults"]
            if (faults["exit-in-callback"]["exit"] != 9 or faults["nested-exit"]["exit"] != 11 or
                    any(faults[key]["destroy"] != 0 for key in
                        ("exit-in-callback","memory-in-callback","uncaught-in-callback","nested-exit")) or
                    any(faults["direct-"+key]["destroy"] != 7 for key in ("exit","memory","throw"))):
                raise ValueError("PHP cleanup status")
            detail += (" The client releases each temporary owner, including after exit or memory exhaustion. "
                       "Direct callbacks through the C API still leave a pin in the failure controls.")
    if profile in ("c", "cpp", "rust", "php-native"):
        package += " " + read(record)["runtimeArchive"]
    return dict(profile=profile, label=LABEL[profile], route=route, capability=capability,
                status=status, detail=detail, results=source, results_sha256=digest(source) if source else "",
                release=record, release_sha256=digest(record) if record else "", packages_sha256=package, replay=replay)

rows = [observe(profile,route,cap) for profile in LABEL for route in ("ordinary","reviewed") for cap in CAPS]
if len({(r["profile"],r["route"],r["capability"]) for r in rows})!=102:
    raise ValueError("incomplete matrix")
if Counter(r["status"] for r in rows) != {"Native":60, "Node":12, "Browser":18, "PHP-Wasm":6, "Wasmtime":6}:
    raise ValueError("unverified coverage")
stream = io.StringIO()
writer = csv.DictWriter(stream, fieldnames=list(rows[0]), lineterminator="\n")
writer.writeheader()
writer.writerows(rows)
data = json.dumps(rows,ensure_ascii=False,separators=(",",":")).replace("<","\\u003c")
page = (ROOT/"template.html").read_text().replace("@RECORDS@",data)
for filename, content in [("matrix.csv",stream.getvalue()), ("matrix.html",page)]:
    path = ROOT / filename
    if sys.argv[1:] == ["--record"]:
        path.write_text(content)
    elif path.read_text() != content:
        raise ValueError("stale "+filename)
print("Verified 17 profiles, 34 profile and route combinations and 102 capability outcomes")
