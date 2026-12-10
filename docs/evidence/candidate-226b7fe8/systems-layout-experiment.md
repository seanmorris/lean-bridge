# A relocatable SDK layout for Linux consumers

The layout under test is a downstream executable in `prefix/bin` and its SDK
libraries in `prefix/lib`. The application and the libraries move together.
An executable installed elsewhere needs its own deployment policy.

The experiment links the existing [HostNull public callers](../../../tests/fixtures/host-null-consumers)
against C, C++, and WIT/WASI SDKs from the two [original uploads](systems-host-null.md).
Only copies of the package discovery metadata change. The headers, libraries,
callers, and input archives do not. The consumer project sets no rpath.

| Package metadata | Direct pkg-config caller after move | CMake-installed caller after move |
| --- | --- | --- |
| Original published defaults | Cannot find the library | Cannot find the library |
| Inline `-Wl,-rpath,$ORIGIN/../lib` | Loads the moved SDK | The ELF contains `$$ORIGIN/../lib`; loading fails |
| Previous prefix first, relative fallback second | Runs, but loads the old SDK if it reappears | Runs, but loads the old SDK if it reappears |
| Relative path supplied through a compiler response file | Loads the moved SDK | Loads the moved SDK, with either discovery interface |

Across both authoring routes, 0 of 16 callers ran after relocation with the
original metadata, 6 of 16 with the inline flag, and 16 of 16 with the
response file. All 16 stale-first callers also ran, but selected the wrong
installation when the old directory was repopulated.

The working variant ships a small file, `lib/lean-bridge-bin-layout.rsp`,
containing one GCC driver option:

```text
-Wl,-rpath,$ORIGIN/../lib
```

The `.pc` file exposes `@${libdir}/lean-bridge-bin-layout.rsp` in `Libs:`
instead of the old absolute rpath flag. The imported CMake target exposes
`@${_LB_PREFIX}/lib/lean-bridge-bin-layout.rsp` in `INTERFACE_LINK_OPTIONS`.
The response file is read at **link time**; the runtime loader sees just
`$ORIGIN/../lib`. A fresh project needs neither a linker override nor a
loader environment variable. CMake config packages exist for C and C++;
the WIT native caller uses pkg-config, directly or through CMake.

**Why check more than an exit code?** A binary with an old absolute directory
and a relative fallback can pass even after relocation. For this control the
experiment then populates the old directory with the *same* original library
bytes. The old and new SHA-256s match, but glibc's selected paths reveal which
installation won. The response-file variant still uses the moved SDK; the
stale-first control does not. The exact-handoff install gate now rejects
nonportable installed search paths even when all calls passed.

### Reproduce the experiment

On Linux x86-64 with glibc, GCC/G++, GNU ld, CMake, pkg-config, Python 3,
tar and unzip, place the original uploads in a directory as `ordinary.zip`
and `reviewed.zip`. Run from the verifier checkout:

```sh
node scripts/probe-candidate-systems-layout.mjs "$UPLOAD_DIR" layout.json
cmp layout.json docs/evidence/candidate-226b7fe8/systems-layout-experiment.json
```

The [report](systems-layout-experiment.json) identifies the sources, archive
and metadata hashes, tool versions, ELF search paths, exit codes, assertion
counts, and hashes of the loaded-library maps from the [install control](systems-cmake-install.json).
Both the initial and moved SDK paths contain spaces. Each caller runs from
an unrelated directory with the source and build trees gone. These results
describe the tested GNU/Linux toolchain, not all generators, linkers, or OSes.

**Release decision:** apply the chosen layout in the package generators on a
successor candidate, include the response file in each package's manifest,
and rebuild. Run the exact-handoff install check on unchanged archives from
that producer; include Watch and every affected generator and layout. This
experiment does not qualify any frozen package. The [candidate ledger](README.md)
tracks how many positions still lack default-relocation evidence.
