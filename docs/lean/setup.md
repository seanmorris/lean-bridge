# Set up the author tools

By default every target builds in Docker or native Nix, which supply Lean 4.37.1 and every compiler a package needs. Install Node 22, Git, and either Docker or, on x86-64 Linux, Nix. [Select the build backend](#select-the-build-backend) explains the choice. The table lists the tools a build needs only with `LEAN_BRIDGE_BUILD_BACKEND=host`, which builds with this machine's tools for local work and cannot be published.

| Target | Host build tools | Runtime preparation |
| --- | --- | --- |
| [JavaScript / TypeScript (npm)](../publish/npm.md) | The local author SDK, for [owned values](../publish/npm.md#build-owned-value-npm-packages), IO, host imports, tasks, and async iterators. npm packages of primitive values have no host build. | Use the runtime for your npm profile. The isolated engine supplies its own compiler. |
| Perl (CPAN) | Lean 4.37.1, a C compiler, and the selected Perl interpreters on x86-64 Linux with glibc 2.38 or newer | A host build prepares XS variants for the selected Perls. Docker and Nix builds ship the XS as source, compiled when the package installs. |
| Python | The C author tools plus Python 3.11 or newer; see [PyPI](../publish/pypi.md#build-an-ordinary-lean-project) | The wheel includes its native libraries and loads a shared runtime automatically. |
| Rust | The C author tools, Rust 1.90+ and Cargo; see [Cargo](../publish/cargo.md#build-an-ordinary-lean-project) | The crate embeds its native libraries and loads a shared runtime automatically. |
| C | Lean 4.37.1, a C11 compiler, and binutils on Linux x86-64; see [C packages](../publish/c.md) | The native build includes the matching runtime in the archive. |
| C++ | The C author tools plus a C++20 compiler; see [C++ packages](../publish/cpp.md) | C and C++ share one native component and runtime. |
| C# / .NET | The C author tools plus .NET SDK 8; see [NuGet](../publish/nuget.md#build-an-ordinary-lean-project) | The package includes the matching native library and runtime. |
| Java and Kotlin | The C author tools plus JDK 22; Maven and Kotlin tooling for their examples; see [Maven](../publish/maven.md#build-an-ordinary-lean-project) | The JAR includes the matching native library and runtime. |
| Ruby | The C author tools plus Ruby 3.3 and RubyGems; see [RubyGems](../publish/rubygems.md#build-an-ordinary-lean-project) | The gem includes the matching native library and runtime. |
| Native PHP | The C author tools and PHP 8.2+; see [PHP](../publish/php.md#build-an-ordinary-lean-project). Composer and FFI for installed acceptance. | Ordinary CLI packages bundle native libraries and load them automatically. The Alpha Zend recipe additionally needs PHP headers. |
| PHP-Wasm | Lean 4.37.1 and the pinned Emscripten 3.1.68 installation; see [PHP](../publish/php.md#build-an-ordinary-php-wasm-package) | Use the CLI's bundled runtime and configured PHP headers, or a separate prepared compiler-input bundle. |
| WIT / WASI | The C author tools, wasm-tools 1.245.1 and Wasmtime C API 42.0.1; see [WIT / WASI](../publish/wit-wasi.md#build-an-ordinary-lean-project) | The archive includes the executable adapter, native host, and runtime. |

For Perl, use the [native build configuration and toolchain selection](../publish/cpan.md#build-an-ordinary-lean-project). The Nix `perl-build-engine` supplies the pinned compiler environment. The Wasm runtime checks below apply to npm only.

Every target in the table builds from ordinary Lean source. [Target selection](../publishing.md) lists what each one produces.

## Install a prepared CLI

Obtain a runtime-inclusive CLI archive and its reviewed SHA-256 from the maintainer. The CLI has no public npm release yet. Contributors can [build and test a standalone candidate](../contributing/testing.md#standalone-cli-package).

Set the archive's absolute path and allocate a work directory:

```sh
export LEAN_BRIDGE_CLI_ARCHIVE=/absolute/path/to/lean-bridge-0.1.0-rc.1.tgz
export LEAN_BRIDGE_WORK=$(mktemp -d)
sha256sum "$LEAN_BRIDGE_CLI_ARCHIVE"
tar -xOf "$LEAN_BRIDGE_CLI_ARCHIVE" package/cli-package-inventory.json
```

Compare the hash with the maintainer's reviewed value. For npm builds, check that the inventory has `runtimeIncluded: true`. For PHP-Wasm builds, check `phpWasmInputsIncluded: true`, or supply a [separate input bundle](../publish/php.md#build-an-ordinary-php-wasm-package). Neither input is needed for [receipt verification](../consume/receive-package.md#install-the-verifier-cli).

Install the verified archive into the work directory:

```sh
npm install --prefix "$LEAN_BRIDGE_WORK/cli" --offline --ignore-scripts --no-audit --no-fund "$LEAN_BRIDGE_CLI_ARCHIVE"
export PATH="$LEAN_BRIDGE_WORK/cli/node_modules/.bin:$PATH"
lean-bridge --version
lean-bridge --help
```

The prepared CLI uses bundled inputs automatically. Leave `LEAN_BRIDGE_RUNTIME_ROOT` unset for npm and `LEAN_BRIDGE_PHP_INPUTS` unset for PHP-Wasm. You do not need a Lean Bridge checkout. Keep the work directory for the author tutorial and its separate test application.

## Select the build backend

`LEAN_BRIDGE_BUILD_BACKEND` chooses where a build runs. Leave it unset, or set it to `auto`, to build in Docker when its daemon is running and in native Nix otherwise. Set it to `docker` or `nix` to require one of them; the build stops if that one is unavailable. Set it to `host` to build with the Lean and compilers installed on this machine. A build never switches to the host on its own.

Every package builds in Docker or native Nix. The table shows the engine each kind of package uses, and what `host` uses instead:

| Packages | `auto`, `docker`, or `nix` | `host` |
| --- | --- | --- |
| npm, primitive values | Docker or native Nix | Not available |
| npm, owned values | Docker or native Nix | Local author SDK |
| npm with IO or host imports | Docker or native Nix | Local author SDK |
| npm with threaded tasks or async iterators | Docker or native Nix | Local author SDK |
| C, C++, Python, CPAN, Ruby, native PHP, .NET, Java, Kotlin, Rust, and WIT/WASI | Docker or native Nix | Installed tools |
| PHP-Wasm | Docker or native Nix | Installed tools |
| PHP-Wasm with tasks or host imports | Docker or native Nix, in the npm engine | Local author SDK |
| Native packages combined with npm | Docker or native Nix, each member in its own engine | Installed tools, except for npm packages of primitive values |
| Sets that include PHP-Wasm | Docker or native Nix, each member in its own engine | Installed tools, except for npm packages of primitive values |

A native build downloads only the toolchains its targets use. C, C++, Python, and CPAN packages need the base engine: Lean, a C compiler, Python, and Perl. Each other family adds its own toolchains to that base: Ruby 3.3, PHP 8.2, and the .NET 8 SDK for Ruby, native PHP, and .NET; JDK 22 and Kotlin 2.2.0 for Java and Kotlin; Rust 1.90.0 for Rust; and wasm-tools 1.245.1 with the Wasmtime 42.0.1 C API for WIT/WASI. A build whose targets span more than one family uses an engine with all of them. `builder-identity.json` names the engine a build used. Rust packages check against their pinned crates.io dependencies, which Nix fetches by checksum, so the build itself makes no network requests.

PHP-Wasm packages build with Emscripten 3.1.68, the version PHP-Wasm itself is built with, from the release archive emsdk installs. Its compiler runs unmodified, because a PHP-Wasm package must come from the same compiler bytes as the PHP-Wasm runtime it links against, so it uses the system's glibc loader: the Docker builder has one, and a native Nix build needs a Linux host that does (most distributions; on NixOS, use Docker). The prebuilt PHP-Wasm runtime and configured PHP headers are the compiler inputs that ship with the Lean Bridge CLI, or the bundle `LEAN_BRIDGE_PHP_INPUTS` names; the build passes them to the engine pinned by identity, so the engine reproduces the package given those inputs and does not rebuild PHP or its runtime.

npm packages with tasks or async iterators compile against a threaded SDK that the engine builds itself, the first time it is needed, with the same Emscripten it compiles packages with; the SDK records that compiler, and a package build refuses any other. npm packages with IO or host imports embed the shared JavaScript runtime that ships with the Lean Bridge CLI. The build passes it to the engine pinned by hash, so the engine reproduces the package given that runtime; it does not rebuild the runtime from source. A package with tasks or async iterators embeds the SDK's threaded runtime, so its build does not need the CLI's runtime.

Every engine builds from a copy of the project and its locked Lake dependencies, not from the directory it is given. The build captures both from your tree and stages the copy beside the engine's request. The engine checks the copy against the hashes the request pins before it compiles anything, so a clean checkout without `.lake` builds the same package. Docker has to see the staged copy. It is written under the system's temporary directory, or under `LEAN_BRIDGE_DOCKER_STAGING_ROOT` when you set it.

A Docker or Nix build also packs each npm package's archives inside the engine. The shared runtime's version [records the Node, zlib, and ICU versions that packed it](../publish/npm.md#publish-an-ordinary-component), so the engine's Node decides it, not the Node on this machine. A host build packs with this machine's Node.

Native Nix builds run on x86-64 Linux. On other machines, use Docker. CPAN packages built in Docker or Nix ship their XS as source, as CPAN distributions usually do: the Lean core is still built in Nix, installing the package compiles the XS with a C compiler and the headers for the installing Perl, and `LEAN_BRIDGE_PERL_INSTALL_MODE=prebuilt-only` fails for them. Host builds still compile prebuilt XS for each Perl in `LEAN_BRIDGE_PERLS`. Compiler-backed `analyze` runs in Docker or native Nix and needs no shared Wasm runtime; it does not accept `host`.

A host build is for local use. The build writes `builder-identity.json` beside its package-set receipt, recording that it was built on the host and with which tools, and `lean-bridge verify` reports that record. `lean-bridge publish --dry-run` with `LEAN_BRIDGE_BUILD_BACKEND=host` stops with `host-build-not-publishable` before it checks out or builds anything. It also checks each finished build and refuses any that was not built in Docker or Nix, before comparing or authorizing anything.

The CLI does not ship any prebuilt engine images yet. When a release lists an image for your exact engine sources, Docker can pull it by digest. The build then runs without network access. Set `LEAN_BRIDGE_ENGINE_IMAGES=off` to use the source builder. A custom `LEAN_BRIDGE_BUILDER_IMAGE`, `--cache off`, or `--cache refresh` also selects the source builder. If a matching image fails to load or run, the CLI reports the failure instead of silently rebuilding.

For Docker, start the daemon and select it:

```sh
docker info
export LEAN_BRIDGE_BUILD_BACKEND=docker
```

For Nix, enable flakes and `nix-command` in your Nix configuration, then select it:

```sh
nix --version
export LEAN_BRIDGE_BUILD_BACKEND=nix
```

The CLI uses its packaged, pinned builder inputs. Docker builds the pinned image locally unless you supply a reviewed image digest. The first build may download and compile those inputs. Distribution of the prepared builder image and signed Nix cache remains part of the [release plan](../architecture/npm-release-plan.md#runtime-and-builder-distribution).

Check the host and available work space:

```sh
node --version
git --version
df -h "$LEAN_BRIDGE_WORK"
```

## Check Lean locally

If your Lean development environment uses elan, install and check the tutorial's compiler:

```sh
elan toolchain install leanprover/lean4:v4.37.1
elan run leanprover/lean4:v4.37.1 lean --version
```

The tutorial's `lean-toolchain` file selects that version when you run `lean` from its project directory. If you use a direct compiler installation, check `lean --version` and confirm `4.37.1`.

Continue with [a new component](first-component.md) or [an existing library](existing-package.md). The checkout setup has moved to Contributing; the links below preserve its existing bookmarks.

## Install the local CLI

Follow [Install the local CLI](../contributing/author-toolchain.md#install-the-local-cli) in Contributing.

## Prepare the shared runtime with Nix

Follow [Prepare the shared runtime with Nix](../contributing/author-toolchain.md#prepare-the-shared-runtime-with-nix) in Contributing.

## Prepare the shared runtime with Docker

Follow [Prepare the shared runtime with Docker](../contributing/author-toolchain.md#prepare-the-shared-runtime-with-docker) in Contributing.

## Use the checkout's Lean compiler

Follow [Use the checkout's Lean compiler](../contributing/author-toolchain.md#use-the-checkouts-lean-compiler) in Contributing.

## Confirm the runtime files

Follow [Confirm the runtime files](../contributing/author-toolchain.md#confirm-the-runtime-files) in Contributing.
