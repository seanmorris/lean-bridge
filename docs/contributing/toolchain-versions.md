# Engine and CI host toolchains

Generated from `config/toolchain-versions.json` using `node scripts/check-toolchain-versions.mjs --write`.

The engine uses nixpkgs `b134951a4c9f3c995fd7be05f3243f8ecd65d798` and hashed compiler downloads. The host column shows selectors. A major or minor selector, apt or runner permits drift.

| Tool | Engine | Host | Reason for differences |
| --- | --- | --- | --- |
| JDK | 22+36 | 22.0.2 | Temurin supplies the patch version used by the installed JVM clients. |
| .NET SDK | 8.0.300 | 8.0.424, 8.0.428 | The managed signature replay requires both publisher SDKs. |
| Maven | 3.9.6 | 3.9.11, apt | The host accepts preinstalled Maven 3.9.11 and otherwise uses apt. |
| Ruby | 3.3.5 | 3.3.12 | Installed clients use the pinned Ruby 3.3 patch release. |
| Node.js | 22.10.0 | 22.23.2, 22.23.5 | The CLI and consumer jobs use the packing patch. Gallery jobs keep the previously recorded patch. |
| Python | 3.11.10 | 3.11.16, 3.11.18, 3.12.16 | The installed matrix exercises two Python floors. The scripting HostNull replay retains 3.11.16. |
| GCC | 13.2.0 | runner | The host uses the Ubuntu build-essential package. |
| PHP | 8.2.27 | apt | PHP CLI comes from the runner distribution. |
| Composer | 2.7.7 | apt | The host uses the distribution package. |
| Perl | 5.38.2 | 5.36.3, 5.38.2 | Clients exercise both threading modes and two interpreter releases. |
| GMP | 6.3.0 | apt | Public host headers come from libgmp-dev. |
| Lean | 4.37.1 | 4.37.1 | Same version |
| Emscripten | 6.0.6 | 6.0.6 | Same version |
| PHP-Wasm Emscripten | 3.1.68 | 3.1.68 | Same version |
| wasm-tools | 1.245.1 | 1.245.1 | Same version |
| Wasmtime C API | 42.0.1 | 42.0.1 | Same version |
| Rust | 1.90.0 | 1.90.0 | Same version |
| Kotlin | 2.2.0 | 2.2.0 | Same version |
