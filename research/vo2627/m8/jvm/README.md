# Java and Kotlin callers of the installed SDK

**VO #2643 · 30 December 2026 · Linux x86-64**

[JavaCaller.java](JavaCaller.java) and [KotlinCaller.kt](KotlinCaller.kt) compile in separate directories against the same installed JAR for an authoring route. Each makes its own calls to 26 copied operations, 5 dictionary operations and 7 live View sites. Both library orders passed on the [ordinary](evidence/ordinary.json) and [reviewed](evidence/reviewed.json) routes.

| Caller | Copy checks | Dictionary checks | View checks | Expected refusals within those checks |
| --- | ---: | ---: | ---: | ---: |
| Java 22.0.2 | 42 | 33 | 41 | 47 |
| Kotlin 2.2.0 on JDK 22.0.2 | 41 | 42 | 41 | 55 |

Counts apply per route and load order, before warmup. They include positive and negative checks. Java uses records and sealed cases. Kotlin uses its own generated class hierarchy, with Kotlin metadata. The Kotlin caller also tries null through Java reflection, a nullable array element and duplicate nested keys. Both callers check structural equality and hash codes, cycles, the 63-level tree boundary, invalid UTF-16, NUL, large naturals, numeric strings, scalar ordering across the UTF-16 surrogate range and allocation recovery.

## Keep the session on one thread

Open a Java session with `Views.open()` or a Kotlin session with `Live.open()`. Use try-with-resources or `use` for the session and every handle. See the [three examples](../../../../docs/concepts/ownership.md#managed-view-sessions).

Transferring a root invalidates its original token and its borrowed child. A retained child still yields a detached snapshot. Passing the root back increments the pass counter without taking a snapshot. Both callers check that the native owner, slot and copied output counts return to zero.

A virtual thread could neither read nor close a View opened on the main thread. The package refused copies there too. A visit pins the View. [Views.java](Views.java) catches a thrown object inside the upcall, lets the visit finish, closes the FFM arena and throws the same object again. Both callers verified that the root remained usable.

## Package boundaries

[Generation](generate.mjs) rechecks both M3 receipts, compares their selected surfaces, adds the five M5 operations and checks the seven M6 sites. The research package uses the generated value types and iterative codecs with the installed SDK's entry points and refusal status 4. [The loader](GraphNative.java) checks all 53 sizes and alignments, verifies four library digests before loading, compares the two runtime addresses and keeps the libraries mapped for the process lifetime. Each caller rejects the other route's SDK in a separate process.

Two clean builds per route produced identical JAR and POM bytes. The harness deletes both build trees before installation. [Install.java](Install.java) uses Maven 3.9.11's Resolver offline to install the JAR, POM and local Kotlin standard library in a fresh repository for each caller. The harness moves the repository before dependency resolution, checks the resolved files and compiles each caller separately. At runtime the caller checks which JAR supplied its API.

Use one authoring route per process, a trusted installation directory and the matching external SDK. Java needs `--enable-native-access=ALL-UNNAMED` and `-Dvo.sdk=/path/to/package`. A session has to close on the owner thread. The experiment covers a single process and application class loader. It leaves process forks, simultaneous class loaders, adversarial native inputs, sustained memory pressure and wider performance qualification open. It changes no installed release API.

## Replay

Run `bash run.sh check` with Python 3 to validate saved records, including rejection of altered counts and route identities. The check also verifies the packaged JAR and POM when the ZIP's `packages` directory is present.

For live tests use Linux x86-64, the recorded JDK, Kotlin compiler, Maven and [glibc 2.39 libraries](../python/glibc239.json). Set `JAVA_HOME`, `KOTLIN_HOME` (the directory containing `bin/kotlinc`), `MAVEN_HOME` and `JVM_GLIBC`. The ZIP contains neither the toolchains nor glibc. The commands use at most two CPUs at low priority.

- In the extracted ZIP run `bash run.sh install`. This uses `packages/{ordinary,reviewed}` and `../native/packages`. Override them with `JVM_PACKAGES` and `ARCHIVES`.
- In the full source checkout run `bash run.sh replay` with Node 22.24.0 to rebuild twice before installation. Set `ARCHIVES` to the directory containing `ordinary1`, `reviewed1` and `runtime.tgz`.
- Set `WORK` to a new absolute path to keep the installations and fresh `timing.json`. The harness compares the exact reports separately from elapsed times.

## Warmup

Each process timed one first tree copy including package initialization. After functional tests it ran 256 warmup copies and checked 512 more. The final check verified no outstanding native copies. The [raw rows](evidence/timing.json) give the route, caller, first library, first call in nanoseconds and elapsed nanoseconds for the 512 calls. The first Java call took 909 to 1,116 ms and the first Kotlin call took 1,264 to 1,427 ms. The later batches averaged 237 to 312 µs per Java call and 253 to 571 µs per Kotlin call. These four processes per language used a shared machine. The [C# smoke test](../dotnet/README.md#warmup) uses a different tree and validation path.
