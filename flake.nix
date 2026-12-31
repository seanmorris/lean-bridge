{
  description = "Lean WebAssembly bridge architecture-testing POC";

  # Keep the architecture POC evaluable by the Nix 2.8 baseline documented in
  # docs/evidence/toolchain-inventory.md. Production will pin a newer Nix too.
  inputs.nixpkgs.url = "github:NixOS/nixpkgs/nixos-24.05";

  outputs = { self, nixpkgs }:
    let
      systems = [ "x86_64-linux" "aarch64-linux" ];
      forAllSystems = f: nixpkgs.lib.genAttrs systems (system: f nixpkgs.legacyPackages.${system});
    in {
      devShells = forAllSystems (pkgs: {
        default = pkgs.mkShell {
          LEAN_BRIDGE_TEST_GLIBC_LIBRARY_PATH = "${pkgs.glibc}/lib";
          LEAN_BRIDGE_TEST_GLIBC_LOADER = "${pkgs.glibc}/lib/ld-linux-x86-64.so.2";
          packages = with pkgs; [
            bash
            bison
            binaryen
            cacert
            clang
            cmake
            curl
            cargo
            dotnet-sdk_8
            flex
            gmp
            gperf
            git
            jdk22_headless
            jq
            kotlin
            lld
            m4
            ninja
            nodejs_22
            openssl
            patchelf
            perl
            php82
            php82.unwrapped.dev
            php82Packages.composer
            pkg-config
            (python3.withPackages (pythonPackages: [ pythonPackages.pip ]))
            re2c
            rustc
            libuv
            llvm
            maven
            ruby_3_3
            wabt
            wasm-tools
            xz
            zip
            zstd
          ];

          shellHook = ''
            export LEAN_WASM_PROJECT_ROOT="$PWD"
            echo "Run: npm run bootstrap"
          '';
        };
      });

      packages = forAllSystems (pkgs:
        let
          wasmToolchain = import ./nix/wasm-toolchain.nix { inherit pkgs; };
          phpWasmToolchain = import ./nix/php-wasm-toolchain.nix { inherit pkgs; };
          wasmtimeCapiArchive = pkgs.fetchurl {
            url = "https://github.com/bytecodealliance/wasmtime/releases/download/v42.0.1/wasmtime-v42.0.1-x86_64-linux-c-api.tar.xz";
            hash = "sha256-IJekc1GRikRrJsfmX0hyePY7yUdZG3GJfbVHzZDAUII=";
          };
          wasmtimeCapi = pkgs.runCommand "wasmtime-42.0.1-x86_64-linux-c-api" {
            nativeBuildInputs = [ pkgs.gnutar pkgs.xz ];
          } ''
            mkdir -p "$out"
            tar -xJf '${wasmtimeCapiArchive}' --strip-components=1 -C "$out"
          '';
          # Toolchains newer than the locked nixpkgs provides, pinned to the release archives and
          # SHA-256 sums CI uses (scripts/bootstrap-rust-ci.sh, download-pinned-release-asset.sh
          # and bootstrap-toolchains.sh). Generated crates need Rust 1.90, ordinary Maven packages
          # need Kotlin 2.2.0, and CI checks WIT packages with wasm-tools 1.245.1. Only the full
          # native engine outputs that need them use them. Each keeps its upstream license files.
          rustToolchain = pkgs.stdenv.mkDerivation {
            pname = "rust-toolchain";
            version = "1.90.0";
            src = pkgs.fetchurl {
              url = "https://static.rust-lang.org/dist/rust-1.90.0-x86_64-unknown-linux-gnu.tar.xz";
              hash = "sha256-v/iXTy0+5sDmrJJrUz9lu902l9LCuSW9rl9Fue7RCmc=";
            };
            nativeBuildInputs = [ pkgs.autoPatchelfHook ];
            buildInputs = [ pkgs.stdenv.cc.cc.lib pkgs.zlib ];
            dontUnpack = true;
            dontConfigure = true;
            dontBuild = true;
            # Stripping the prebuilt compiler and its LLVM libraries makes rustc crash.
            dontStrip = true;
            installPhase = ''
              archive=rust-1.90.0-x86_64-unknown-linux-gnu
              tar -xJf "$src" "$archive/install.sh" "$archive/components" "$archive/rust-installer-version" \
                "$archive/rustc" "$archive/cargo" "$archive/rust-std-x86_64-unknown-linux-gnu"
              bash "$archive/install.sh" --prefix="$out" --disable-ldconfig \
                --components=rustc,cargo,rust-std-x86_64-unknown-linux-gnu
              rm -rf "$archive"
            '';
            doInstallCheck = true;
            installCheckPhase = ''
              version=$("$out/bin/rustc" --version)
              echo "$version"
              test "$version" = 'rustc 1.90.0 (1159e78c4 2025-09-14)'
              "$out/bin/cargo" --version
            '';
            meta.platforms = [ "x86_64-linux" ];
          };
          # Generated crates depend on the crates in src/backends/rust/dependencies.lock. Nix fetches
          # them by their checksums, and Cargo reads them offline through this configuration, so
          # a locked build never downloads from crates.io.
          rustVendoredCrates = pkgs.rustPlatform.importCargoLock {
            lockFile = ./src/backends/rust/dependencies.lock;
          };
          cargoOfflineConfig = pkgs.writeText "lean-bridge-cargo-config.toml" ''
            [source.crates-io]
            replace-with = "vendored-sources"

            [source.vendored-sources]
            directory = "${rustVendoredCrates}"

            [net]
            offline = true
          '';
          kotlinCompiler = pkgs.stdenvNoCC.mkDerivation {
            pname = "kotlin-compiler";
            version = "2.2.0";
            src = pkgs.fetchurl {
              url = "https://github.com/JetBrains/kotlin/releases/download/v2.2.0/kotlin-compiler-2.2.0.zip";
              hash = "sha256-GttvGlhFugqlpZ5BLkTI5AUja5V94aloNhnx3KOxaTI=";
            };
            nativeBuildInputs = [ pkgs.unzip ];
            dontUnpack = true;
            dontConfigure = true;
            dontBuild = true;
            installPhase = ''
              mkdir -p "$out"
              unzip -q "$src" -d "$out"
            '';
          };
          wasmTools = pkgs.stdenv.mkDerivation {
            pname = "wasm-tools";
            version = "1.245.1";
            src = pkgs.fetchurl {
              url = "https://github.com/bytecodealliance/wasm-tools/releases/download/v1.245.1/wasm-tools-1.245.1-x86_64-linux.tar.gz";
              hash = "sha256-sXHiD9EH5j6J72yTa1WBWXZmoIavZ314GN6St83VqG0=";
            };
            nativeBuildInputs = [ pkgs.autoPatchelfHook ];
            buildInputs = [ pkgs.stdenv.cc.cc.lib ];
            dontConfigure = true;
            dontBuild = true;
            dontStrip = true;
            installPhase = ''
              mkdir -p "$out/bin" "$out/share/licenses/wasm-tools"
              install -m 0755 wasm-tools "$out/bin/wasm-tools"
              cp LICENSE* "$out/share/licenses/wasm-tools/"
            '';
            doInstallCheck = true;
            installCheckPhase = ''
              "$out/bin/wasm-tools" --version | grep -q '^wasm-tools 1.245.1 '
            '';
            meta.platforms = [ "x86_64-linux" ];
          };
          coreSourceBoundary = builtins.fromJSON (builtins.readFile ./nix/core-source-boundary.json);
          componentEngineSourceBoundary = builtins.fromJSON (builtins.readFile ./nix/component-engine-source-boundary.json);
          npmEffectsEngineSourceBoundary = builtins.fromJSON (builtins.readFile ./nix/npm-effects-engine-source-boundary.json);
          phpWasmEngineSourceBoundary = builtins.fromJSON (builtins.readFile ./nix/php-wasm-engine-source-boundary.json);
          taskSdkSourceBoundary = builtins.fromJSON (builtins.readFile ./nix/task-sdk-source-boundary.json);
          perlEngineSourceBoundary = builtins.fromJSON (builtins.readFile ./nix/perl-engine-source-boundary.json);
          # The native engine: one locked definition that native Nix runs directly and the
          # Docker builder runs through its entrypoint. `profile` names the targets its tools
          # cover; scripts/run-perl-engine.mjs accepts only those. Each extra variable is a
          # NAME='value' word added to the engine's environment; `setup` runs first, in the
          # engine's scratch home.
          mkNativeEngine = { name, profile, extraInputs ? [ ], extraVariables ? [ ], setup ? "" }:
            let
              engineInputs = [
                pkgs.nodejs_22 pkgs.stdenv.cc pkgs.binutils pkgs.perl pkgs.python3
                pkgs.gnumake pkgs.gnutar pkgs.gzip pkgs.xz pkgs.m4
                pkgs.gnused pkgs.gnugrep pkgs.gawk pkgs.diffutils pkgs.findutils
                pkgs.coreutils pkgs.glibc.bin pkgs.git
                # The C package builds GMP from its pinned source with `sh configure`.
                pkgs.bash
              ] ++ extraInputs;
              engineSource = builtins.path {
                name = "lean-bridge-native-engine-source";
                path = self;
                filter = path: type:
                  let relative = relativeSourcePath path;
                  in if type == "directory" then relative == "" || pkgs.lib.any
                    (file: pkgs.lib.hasPrefix "${relative}/" file) perlEngineSourceBoundary.includedFiles
                  else builtins.elem relative perlEngineSourceBoundary.includedFiles;
              };
            in pkgs.writeShellApplication {
              inherit name;
              runtimeInputs = engineInputs;
              text = ''
                # Native Nix runs can share TMPDIR. Each invocation needs private compiler
                # state, including the read-only configuration copied from the store.
                work_home=$(mktemp -d "''${TMPDIR:-/tmp}/lean-bridge-native.XXXXXXXX")
                trap 'rm -rf -- "$work_home"' EXIT
                ${setup}
                env -i \
                  PATH='${pkgs.lib.makeBinPath engineInputs}' \
                  HOME="$work_home" TMPDIR="$work_home" LANG=C.UTF-8 LC_ALL=C.UTF-8 TZ=UTC \
                  NIX_STORE=/nix/store NIX_DONT_SET_RPATH_x86_64_unknown_linux_gnu=1 \
                  LEAN_BRIDGE_LEAN_PREFIX='${wasmToolchain.leanHost}' \
                  CC=cc CXX=c++ \
                  LEAN_BRIDGE_PYTHON='${pkgs.python3}/bin/python3' \
                  LEAN_BRIDGE_PERL_XS=source-only \
                  LEAN_BRIDGE_NATIVE_ENGINE_PROFILE=${profile} \
                  ${pkgs.lib.concatStringsSep " " extraVariables} \
                  C_INCLUDE_PATH='${pkgs.lib.getDev pkgs.libxcrypt}/include' \
                  '${pkgs.nodejs_22}/bin/node' '${engineSource}/scripts/run-perl-engine.mjs' "$@"
              '';
              meta.platforms = [ "x86_64-linux" ];
            };
          # Toolchain families the native engine outputs add to the base engine. Each names its
          # Nix inputs, the NAME='value' variables that point Lean Bridge at them, and any setup
          # the engine runs in its scratch home first.
          nativeEngineFamilies = {
            managed = {
              inputs = [ pkgs.ruby_3_3 pkgs.php82 pkgs.dotnet-sdk_8 ];
              variables = [
                "LEAN_BRIDGE_RUBY='${pkgs.ruby_3_3}/bin/ruby'"
                "LEAN_BRIDGE_PHP='${pkgs.php82}/bin/php'"
                "LEAN_BRIDGE_DOTNET='${pkgs.dotnet-sdk_8}/bin/dotnet'"
              ];
              setup = "";
            };
            jvm = {
              inputs = [ pkgs.jdk22_headless kotlinCompiler ];
              variables = [
                "LEAN_BRIDGE_JAVAC='${pkgs.jdk22_headless}/bin/javac'"
                "LEAN_BRIDGE_JAVA='${pkgs.jdk22_headless}/bin/java'"
                "LEAN_BRIDGE_KOTLINC='${kotlinCompiler}/kotlinc/bin/kotlinc'"
                "LEAN_BRIDGE_KOTLIN_HOME='${kotlinCompiler}/kotlinc'"
              ];
              setup = "";
            };
            rust = {
              inputs = [ rustToolchain ];
              variables = [
                "LEAN_BRIDGE_RUSTC='${rustToolchain}/bin/rustc'"
                "LEAN_BRIDGE_CARGO='${rustToolchain}/bin/cargo'"
                "CARGO_HOME=\"$work_home/cargo-home\""
              ];
              setup = ''
                mkdir -p "$work_home/cargo-home"
                cp '${cargoOfflineConfig}' "$work_home/cargo-home/config.toml"
              '';
            };
            wit = {
              inputs = [ wasmTools ];
              variables = [
                "LEAN_BRIDGE_WASM_TOOLS='${wasmTools}/bin/wasm-tools'"
                "LEAN_BRIDGE_WASMTIME_C_API='${wasmtimeCapi}'"
              ];
              setup = "";
            };
          };
          mkFamilyEngine = profile: families: mkNativeEngine {
            name = "lean-bridge-native-engine-${profile}";
            inherit profile;
            extraInputs = pkgs.lib.concatMap (family: family.inputs) families;
            extraVariables = pkgs.lib.concatMap (family: family.variables) families;
            setup = pkgs.lib.concatMapStrings (family: family.setup) families;
          };
          sourceRoot = toString self;
          relativeSourcePath = path:
            let absolute = toString path;
            in if absolute == sourceRoot then "" else pkgs.lib.removePrefix "${sourceRoot}/" absolute;
          isWithin = directory: path: path == directory || pkgs.lib.hasPrefix "${directory}/" path;
          coreSource = builtins.path {
            name = "lean-wasm-core-source";
            path = self;
            filter = path: type:
              let
                relative = relativeSourcePath path;
                includedDirectory = pkgs.lib.any (directory: isWithin directory relative)
                  coreSourceBoundary.includedDirectoryPrefixes;
                parentDirectory = relative == "" || pkgs.lib.any
                  (directory: pkgs.lib.hasPrefix "${relative}/" directory)
                  coreSourceBoundary.includedDirectoryPrefixes;
                parentFile = relative == "" || pkgs.lib.any
                  (file: pkgs.lib.hasPrefix "${relative}/" file)
                  coreSourceBoundary.includedFiles;
              in if type == "directory"
                then includedDirectory || parentDirectory || parentFile
                else includedDirectory || builtins.elem relative coreSourceBoundary.includedFiles;
          };
          # The threaded SDK's inputs: the core runtime sources plus the two SDK scripts, the
          # threaded C sources they compile, and the reviewed Init source manifest.
          taskSdkSource = builtins.path {
            name = "lean-bridge-task-sdk-source";
            path = self;
            filter = path: type:
              let
                relative = relativeSourcePath path;
                includedDirectory = pkgs.lib.any (directory: isWithin directory relative)
                  taskSdkSourceBoundary.includedDirectoryPrefixes;
                parentDirectory = relative == "" || pkgs.lib.any
                  (directory: pkgs.lib.hasPrefix "${relative}/" directory)
                  taskSdkSourceBoundary.includedDirectoryPrefixes;
                parentFile = relative == "" || pkgs.lib.any
                  (file: pkgs.lib.hasPrefix "${relative}/" file)
                  taskSdkSourceBoundary.includedFiles;
              in if type == "directory"
                then includedDirectory || parentDirectory || parentFile
                else includedDirectory || builtins.elem relative taskSdkSourceBoundary.includedFiles;
          };
          componentEngineSource = builtins.path {
            name = "lean-bridge-component-engine-source";
            path = self;
            filter = path: type:
              let
                relative = relativeSourcePath path;
                files = componentEngineSourceBoundary.includedFiles
                  ++ componentEngineSourceBoundary.identityFiles
                  ++ coreSourceBoundary.includedFiles;
                includedDirectory = pkgs.lib.any (directory: isWithin directory relative)
                  coreSourceBoundary.includedDirectoryPrefixes;
                parentDirectory = relative == "" || pkgs.lib.any
                  (directory: pkgs.lib.hasPrefix "${relative}/" directory)
                  coreSourceBoundary.includedDirectoryPrefixes;
                parentFile = relative == "" || pkgs.lib.any
                  (file: pkgs.lib.hasPrefix "${relative}/" file)
                  files;
              in if type == "directory"
                then includedDirectory || parentDirectory || parentFile
                else includedDirectory || builtins.elem relative files;
          };
          portablePackages = rec {
            capsule-graph = pkgs.stdenvNoCC.mkDerivation {
              pname = "lean-wasm-capsule-graph-poc";
              version = "0.0.0";
              src = self;
              nativeBuildInputs = [ pkgs.nodejs_22 ];
              dontBuild = true;

              installPhase = ''
                runHook preInstall
                mkdir -p \
                  "$out/src/capsule" \
                  "$out/scripts" \
                  "$out/schema" \
                  "$out/poc/lean-link-spike/capsules" \
                  "$out/resolved"
                cp src/capsule/contract.mjs src/capsule/node.mjs "$out/src/capsule/"
                cp scripts/resolve-lean-graph.mjs "$out/scripts/"
                cp schema/library-capsule.schema.json schema/library-graph-lock.schema.json "$out/schema/"
                cp poc/lean-link-spike/graph-lock.json "$out/poc/lean-link-spike/"
                cp poc/lean-link-spike/capsules/*.json "$out/poc/lean-link-spike/capsules/"
                for profile in side-startup side-lazy final-static; do
                  node scripts/resolve-lean-graph.mjs \
                    --lock poc/lean-link-spike/graph-lock.json \
                    --profile "$profile" \
                    --format json \
                    > "$out/resolved/$profile.json"
                done
                runHook postInstall
              '';
            };

          default = capsule-graph;
        };
        x86WasmPackages = nixpkgs.lib.optionalAttrs (pkgs.system == "x86_64-linux") rec {
          wasm-toolchain = wasmToolchain.emsdk;

          component-runtime = pkgs.stdenvNoCC.mkDerivation {
            pname = "lean-bridge-component-runtime";
            version = "0.0.0";
            src = coreSource;
            nativeBuildInputs = with pkgs; [
              bash
              cmake
              file
              gawk
              git
              gnumake
              gnused
              nodejs_22
              patch
              python3
              libuv
              llvm
            ];

            dontConfigure = true;
            buildPhase = ''
              runHook preBuild
              export LEAN_WASM_HOST_LEAN_PREFIX='${wasmToolchain.leanHost}'
              export LEAN_WASM_LEAN_SOURCE='${wasmToolchain.leanSource}'
              export LEAN_WASM_LIBUV_SOURCE='${wasmToolchain.libuvSource}'
              export LEAN_WASM_EMSDK='${wasmToolchain.emsdk}'
              export EM_CACHE="$TMPDIR/emscripten-cache"
              cp -a '${wasmToolchain.emscriptenUpstream}/emscripten/cache' "$EM_CACHE"
              chmod -R u+w "$EM_CACHE"
              bash scripts/build-lean-runtime.sh
              runHook postBuild
            '';

            installPhase = ''
              runHook preInstall
              runtime_root=$(find build/lean-runtime -mindepth 1 -maxdepth 1 -type d -name '*-browser' -print -quit)
              if [ -z "$runtime_root" ]; then
                echo "component engine runtime was not built" >&2
                exit 1
              fi
              mkdir -p \
                "$out/audit" \
                "$out/cmake/include" \
                "$out/cmake/lib/lean" \
                "$out/source/src/include"
              cp -a "$runtime_root/audit/." "$out/audit/"
              cp -a "$runtime_root/cmake/include/." "$out/cmake/include/"
              cp \
                "$runtime_root/cmake/lib/lean/libInit.a" \
                "$runtime_root/cmake/lib/lean/libleanrt.a" \
                "$out/cmake/lib/lean/"
              cp -a "$runtime_root/source/src/include/." "$out/source/src/include/"
              cp "$runtime_root/source/.lean-wasm-patched" "$runtime_root/source/LICENSE" "$out/source/"
              runHook postInstall
            '';
          };

          # The threaded npm author SDK, built with the npm engine's own Emscripten so its recorded
          # compiler is the one that compiles task packages (javascript-wasm-task-component.mjs
          # refuses any other). The same three steps as CI: the threaded-task Lean runtime, the
          # pinned Init archive, then the SDK.
          task-sdk = pkgs.stdenvNoCC.mkDerivation {
            pname = "lean-bridge-task-sdk";
            version = "0.0.0";
            src = taskSdkSource;
            nativeBuildInputs = with pkgs; [
              bash
              cmake
              file
              gawk
              git
              gnumake
              gnused
              nodejs_22
              patch
              python3
              libuv
              llvm
            ];

            dontConfigure = true;
            buildPhase = ''
              runHook preBuild
              export LEAN_WASM_HOST_LEAN_PREFIX='${wasmToolchain.leanHost}'
              export LEAN_WASM_LEAN_SOURCE='${wasmToolchain.leanSource}'
              export LEAN_WASM_LIBUV_SOURCE='${wasmToolchain.libuvSource}'
              export LEAN_WASM_EMSDK='${wasmToolchain.emsdk}'
              export LEAN_WASM_RUNTIME_PROFILE=threaded-task
              # As in CI: the core facet only; prepare-javascript-task-init.mjs builds the pinned Init.
              export LEAN_WASM_RUNTIME_FACET=core
              export EM_CACHE="$TMPDIR/emscripten-cache"
              cp -a '${wasmToolchain.emscriptenUpstream}/emscripten/cache' "$EM_CACHE"
              chmod -R u+w "$EM_CACHE"
              bash scripts/build-lean-runtime.sh
              core=$(find build/lean-runtime -mindepth 1 -maxdepth 1 -type d -name '*+core' -print -quit)
              if [ -z "$core" ]; then
                echo "threaded-task Lean runtime was not built" >&2
                exit 1
              fi
              node scripts/prepare-javascript-task-init.mjs '${wasmToolchain.leanSource}' "$core" '${wasmToolchain.emsdk}' "$TMPDIR/task-init"
              LEAN_BRIDGE_JS_EMSDK='${wasmToolchain.emsdk}' LEAN_BRIDGE_JS_THREAD_CORE="$core" \
                LEAN_BRIDGE_JS_THREAD_INIT="$TMPDIR/task-init/libTaskInit.a" \
                node scripts/prepare-javascript-task-sdk.mjs "$TMPDIR/task-sdk"
              runHook postBuild
            '';

            installPhase = ''
              runHook preInstall
              mkdir -p "$out"
              cp -a "$TMPDIR/task-sdk/." "$out/"
              runHook postInstall
            '';
          };

          wasm-poc = pkgs.stdenvNoCC.mkDerivation {
            pname = "lean-wasm-architecture-poc";
            version = "0.0.0";
            src = self;
            nativeBuildInputs = with pkgs; [
              bash
              cmake
              file
              gawk
              git
              gnugrep
              gnumake
              gnused
              jq
              nodejs_22
              openssl
              patch
              patchelf
              php82
              php82.unwrapped.dev
              php82Packages.composer
              pkg-config
              python3
              libuv
              llvm
              autoconf
              automake
              libtool
              wabt
              wasm-tools
            ];

            dontConfigure = true;
            buildPhase = ''
              runHook preBuild
              export LEAN_WASM_HOST_LEAN_PREFIX='${wasmToolchain.leanHost}'
              export LEAN_WASM_LEAN_SOURCE='${wasmToolchain.leanSource}'
              export LEAN_WASM_LIBUV_SOURCE='${wasmToolchain.libuvSource}'
              export LEAN_WASM_EMSDK='${wasmToolchain.emsdk}'
              export LEAN_NATIVE_HOST_PREFIX='${wasmToolchain.leanHost}'
              export LEAN_NATIVE_SOURCE='${wasmToolchain.leanSource}'
              export EM_CACHE="$TMPDIR/emscripten-cache"
              cp -a '${wasmToolchain.emscriptenUpstream}/emscripten/cache' "$EM_CACHE"
              chmod -R u+w "$EM_CACHE"

              bash scripts/build-link-spike.sh
              bash scripts/build-lean-link-spike.sh
              LEAN_WASM_RUNTIME_PROFILE=threaded bash scripts/build-lean-link-spike.sh
              node --test tests/**/*.test.mjs
              runHook postBuild
            '';

            installPhase = ''
              runHook preInstall
              mkdir -p "$out/browser" "$out/threaded" "$out/contracts"
              cp -a build/lean-link-spike/. "$out/browser/"
              cp -a build/lean-link-spike-threaded/. "$out/threaded/"
              cp -a \
                poc/lean-link-spike/capsules \
                poc/lean-link-spike/graph-lock.json \
                schema/library-capsule.schema.json \
                schema/library-graph-lock.schema.json \
                "$out/contracts/"
              runHook postInstall
            '';
          };

          universal-core-artifacts = pkgs.stdenvNoCC.mkDerivation {
            pname = "lean-alpha-universal-core-artifacts";
            version = "0.0.0";
            src = coreSource;
            nativeBuildInputs = with pkgs; [
              bash
              cmake
              file
              gawk
              git
              gnugrep
              gnumake
              gnused
              jq
              nodejs_22
              openssl
              patch
              python3
              libuv
              llvm
              wabt
              wasm-tools
            ];

            dontConfigure = true;
            buildPhase = ''
              runHook preBuild
              export LEAN_WASM_HOST_LEAN_PREFIX='${wasmToolchain.leanHost}'
              export LEAN_WASM_LEAN_SOURCE='${wasmToolchain.leanSource}'
              export LEAN_WASM_LIBUV_SOURCE='${wasmToolchain.libuvSource}'
              export LEAN_WASM_EMSDK='${wasmToolchain.emsdk}'
              export EM_CACHE="$TMPDIR/emscripten-cache"
              cp -a '${wasmToolchain.emscriptenUpstream}/emscripten/cache' "$EM_CACHE"
              chmod -R u+w "$EM_CACHE"
              bash scripts/build-lean-link-spike.sh
              runHook postBuild
            '';

            installPhase = ''
              runHook preInstall
              mkdir -p "$out/audit"
              cp -a build/lean-link-spike/lazy "$out/lazy"
              cp build/lean-link-spike/audit/artifact-manifest.json "$out/audit/"
              runHook postInstall
            '';
          };

          perl-build-engine = pkgs.writeShellApplication {
            name = "lean-bridge-perl-engine";
            runtimeInputs = [
              pkgs.nodejs_22 pkgs.stdenv.cc pkgs.binutils pkgs.perl
              pkgs.gnumake pkgs.gnutar pkgs.gzip pkgs.xz pkgs.m4
              pkgs.gnused pkgs.gnugrep pkgs.gawk pkgs.diffutils pkgs.findutils
              pkgs.coreutils pkgs.glibc.bin pkgs.git
            ];
            text = let perlSource = builtins.path {
              name = "lean-bridge-perl-source";
              path = self;
              filter = path: type:
                let relative = relativeSourcePath path;
                in if type == "directory" then relative == "" || pkgs.lib.any
                  (file: pkgs.lib.hasPrefix "${relative}/" file) perlEngineSourceBoundary.includedFiles
                else builtins.elem relative perlEngineSourceBoundary.includedFiles;
            }; in ''
              export LEAN_BRIDGE_LEAN_PREFIX='${wasmToolchain.leanHost}'
              export C_INCLUDE_PATH='${pkgs.lib.getDev pkgs.libxcrypt}/include'
              '${pkgs.nodejs_22}/bin/node' '${perlSource}/scripts/run-perl-engine.mjs' "$@"
            '';
            meta.platforms = [ "x86_64-linux" ];
          };

          # The locked native build for an author's library (VO #2514). It runs the Perl
          # engine's script with its own Lean, C compiler, Perl and Python, and starts from an
          # empty environment, so no tool, compiler override or library path leaks in from
          # the caller. Nix's linker wrapper would add a RUNPATH for every library directory,
          # including /nix/store paths and the build's temporary directory, so it is told not to:
          # shipped libraries must load on a machine without Nix and build to the same bytes.
          # CC and CXX are bare names that resolve on that PATH: GMP writes its compiler into
          # gmp.h, and a store path there would ship in the C package.
          # C, C++, Python, and CPAN packages build here; other native targets follow.
          native-build-engine = mkNativeEngine {
            name = "lean-bridge-native-engine";
            profile = "base";
          };

          # The base engine plus one toolchain family, so an author downloads only the tools for
          # the targets they build. A set that spans families uses -full, which has them all.
          native-build-engine-managed = mkFamilyEngine "managed" [ nativeEngineFamilies.managed ];
          native-build-engine-jvm = mkFamilyEngine "jvm" [ nativeEngineFamilies.jvm ];
          native-build-engine-rust = mkFamilyEngine "rust" [ nativeEngineFamilies.rust ];
          native-build-engine-wit = mkFamilyEngine "wit" [ nativeEngineFamilies.wit ];
          native-build-engine-full = mkFamilyEngine "full" (builtins.attrValues nativeEngineFamilies);

          component-build-engine = pkgs.writeShellApplication {
            name = "lean-bridge-component-engine";
            runtimeInputs = [ pkgs.coreutils pkgs.nodejs_22 pkgs.python3 ];
            text = ''
              # Pack with the npm effects engine's Node and locale. Packaging
              # verified outputs needs neither a writable EM_CACHE nor a compiler.
              if [[ "''${1:-}" == --request && "''${2:-}" == */npm-pack-request.json ]]; then
                exec env -i LANG=C.UTF-8 LC_ALL=C.UTF-8 TZ=UTC \
                  '${pkgs.nodejs_22}/bin/node' '${componentEngineSource}/scripts/run-component-engine.mjs' "$@"
              fi
              export EMSDK='${wasmToolchain.emsdk}'
              export EM_CONFIG='${wasmToolchain.emsdk}/.emscripten'
              export EMSCRIPTEN_ROOT='${wasmToolchain.emscriptenUpstream}/emscripten'
              export EMSDK_NODE='${wasmToolchain.node}/bin/node'
              export PATH='${wasmToolchain.emscriptenUpstream}/emscripten:${wasmToolchain.emscriptenUpstream}/bin:${wasmToolchain.node}/bin':"$PATH"
              engine_cache=$(mktemp -d "''${TMPDIR:-/tmp}/lean-bridge-em-cache.XXXXXX")
              trap 'rm -rf "$engine_cache"' EXIT
              cp -a '${wasmToolchain.emscriptenUpstream}/emscripten/cache/.' "$engine_cache/"
              chmod -R u+w "$engine_cache"
              export EM_CACHE="$engine_cache"
              export LEAN_WASM_HOST_LEAN_PREFIX='${wasmToolchain.leanHost}'
              # No Lean or libuv source: only the derivations that prebuild the runtime
              # read them, and passing them here would ship 617 MiB nothing reads.
              export LEAN_WASM_EMSDK='${wasmToolchain.emsdk}'
              export LEAN_BRIDGE_LEAN='${wasmToolchain.leanHost}/bin/lean'
              export LEAN_BRIDGE_LEAN_PREFIX='${wasmToolchain.leanHost}'
              export LEAN_BRIDGE_JS_EMSDK='${wasmToolchain.emsdk}'
              export LEAN_BRIDGE_JS_TARGET_RUNTIME='${component-runtime}'
              export LEAN_BRIDGE_EMCC='${wasmToolchain.emsdk}/upstream/emscripten/emcc'
              export LEAN_BRIDGE_RUNTIME_ROOT='${component-runtime}'
              '${pkgs.nodejs_22}/bin/node' '${componentEngineSource}/scripts/run-component-engine.mjs' "$@"
            '';
          };

          # npm packages with synchronous IO or host imports build here, from an empty environment
          # with the component engine's pinned Lean, Emscripten and Lean runtime. The shared runtime
          # the package embeds arrives beside the request, pinned by hash. Emscripten writes to its
          # cache, so each run gets a private copy. Threaded packages use the flake's task-sdk.
          npm-effects-build-engine = let
            engineInputs = [
              pkgs.nodejs_22 pkgs.python3 pkgs.bash pkgs.coreutils pkgs.gnutar pkgs.gzip
              pkgs.gnused pkgs.gnugrep pkgs.findutils pkgs.git
            ];
            engineSource = builtins.path {
              name = "lean-bridge-npm-effects-engine-source";
              path = self;
              filter = path: type:
                let relative = relativeSourcePath path;
                in if type == "directory" then relative == "" || pkgs.lib.any
                  (file: pkgs.lib.hasPrefix "${relative}/" file) npmEffectsEngineSourceBoundary.includedFiles
                else builtins.elem relative npmEffectsEngineSourceBoundary.includedFiles;
            };
            emscripten = wasmToolchain.emscriptenUpstream;
          in pkgs.writeShellApplication {
            name = "lean-bridge-npm-effects-engine";
            runtimeInputs = engineInputs;
            text = ''
              work_home=''${TMPDIR:-/tmp}
              engine_cache=$(mktemp -d "$work_home/lean-bridge-em-cache.XXXXXX")
              trap 'rm -rf "$engine_cache"' EXIT
              cp -a '${emscripten}/emscripten/cache/.' "$engine_cache/"
              chmod -R u+w "$engine_cache"
              env -i \
                PATH='${emscripten}/emscripten:${emscripten}/bin:${wasmToolchain.node}/bin:${pkgs.lib.makeBinPath engineInputs}' \
                HOME="$work_home" TMPDIR="$work_home" LANG=C.UTF-8 LC_ALL=C.UTF-8 TZ=UTC \
                EMSDK='${wasmToolchain.emsdk}' EM_CONFIG='${wasmToolchain.emsdk}/.emscripten' \
                EMSCRIPTEN_ROOT='${emscripten}/emscripten' EMSDK_NODE='${wasmToolchain.node}/bin/node' \
                EM_CACHE="$engine_cache" \
                LEAN_WASM_HOST_LEAN_PREFIX='${wasmToolchain.leanHost}' \
                LEAN_WASM_EMSDK='${wasmToolchain.emsdk}' \
                LEAN_BRIDGE_LEAN='${wasmToolchain.leanHost}/bin/lean' \
                LEAN_BRIDGE_LEAN_PREFIX='${wasmToolchain.leanHost}' \
                LEAN_BRIDGE_JS_EMSDK='${wasmToolchain.emsdk}' \
                LEAN_BRIDGE_JS_TARGET_RUNTIME='${component-runtime}' \
                LEAN_BRIDGE_JS_TASK_INPUTS='${task-sdk}' \
                LEAN_BRIDGE_EMCC='${wasmToolchain.emsdk}/upstream/emscripten/emcc' \
                '${pkgs.nodejs_22}/bin/node' '${engineSource}/scripts/run-npm-effects-engine.mjs' "$@"
            '';
            meta.platforms = [ "x86_64-linux" ];
          };

          # Ordinary and owned PHP-Wasm packages build here, from an empty environment with the
          # pinned Lean and the Emscripten 3.1.68 SDK PHP-Wasm is built with. The compiler inputs
          # (the prebuilt runtime and configured PHP headers the CLI ships) arrive beside the
          # request, pinned by identity. Each run gets a private copy of the Emscripten cache.
          php-wasm-build-engine = let
            engineInputs = [
              pkgs.nodejs_22 pkgs.python3 pkgs.bash pkgs.coreutils pkgs.gnutar pkgs.gzip
              pkgs.gnused pkgs.gnugrep pkgs.findutils
            ];
            engineSource = builtins.path {
              name = "lean-bridge-php-wasm-engine-source";
              path = self;
              filter = path: type:
                let relative = relativeSourcePath path;
                in if type == "directory" then relative == "" || pkgs.lib.any
                  (file: pkgs.lib.hasPrefix "${relative}/" file) phpWasmEngineSourceBoundary.includedFiles
                else builtins.elem relative phpWasmEngineSourceBoundary.includedFiles;
            };
            emsdk = phpWasmToolchain.emsdk;
            emscripten = phpWasmToolchain.upstream;
          in pkgs.writeShellApplication {
            name = "lean-bridge-php-wasm-engine";
            runtimeInputs = engineInputs;
            text = ''
              work_home=''${TMPDIR:-/tmp}
              # Emscripten 3.1.68 runs unmodified (see nix/php-wasm-toolchain.nix), so it needs the
              # standard glibc loader. The Docker builder has it; a native Nix host must too.
              if [ ! -e /lib64/ld-linux-x86-64.so.2 ]; then
                echo "error: the PHP-Wasm engine runs Emscripten 3.1.68's release binaries unmodified and needs /lib64/ld-linux-x86-64.so.2; build with LEAN_BRIDGE_BUILD_BACKEND=docker" >&2
                exit 2
              fi
              engine_cache=$(mktemp -d "$work_home/lean-bridge-php-em-cache.XXXXXX")
              trap 'rm -rf "$engine_cache"' EXIT
              cp -a '${emscripten}/emscripten/cache/.' "$engine_cache/"
              chmod -R u+w "$engine_cache"
              env -i \
                PATH='${emscripten}/emscripten:${emscripten}/bin:${phpWasmToolchain.node}/bin:${pkgs.lib.makeBinPath engineInputs}' \
                HOME="$work_home" TMPDIR="$work_home" LANG=C.UTF-8 LC_ALL=C.UTF-8 TZ=UTC \
                LD_LIBRARY_PATH='${pkgs.lib.makeLibraryPath [ pkgs.zlib pkgs.stdenv.cc.cc.lib ]}' \
                EMSDK='${emsdk}' EM_CONFIG='${emsdk}/.emscripten' \
                EMSCRIPTEN_ROOT='${emscripten}/emscripten' EMSDK_NODE='${phpWasmToolchain.node}/bin/node' \
                EM_CACHE="$engine_cache" \
                LEAN_BRIDGE_LEAN='${wasmToolchain.leanHost}/bin/lean' \
                LEAN_BRIDGE_LEAN_PREFIX='${wasmToolchain.leanHost}' \
                LEAN_BRIDGE_PHP_EMSDK='${emsdk}' \
                '${pkgs.nodejs_22}/bin/node' '${engineSource}/scripts/run-php-wasm-engine.mjs' "$@"
            '';
            meta.platforms = [ "x86_64-linux" ];
          };

          native-core-artifacts = pkgs.stdenvNoCC.mkDerivation {
            pname = "lean-alpha-native-core-artifacts";
            version = "0.0.0";
            src = self;
            nativeBuildInputs = with pkgs; [
              bash
              clang
              cmake
              # Lean 4.37 configures Git-backed checker targets even when
              # only leanrt and Init are built. None of them is fetched.
              git
              gnumake
              libuv
              llvm
              nodejs_22
              openssl
              patchelf
              pkg-config
            ];
            dontConfigure = true;
            dontBuild = true;
            dontFixup = true;

            installPhase = ''
              runHook preInstall
              export LEAN_NATIVE_HOST_PREFIX='${wasmToolchain.leanHost}'
              export LEAN_NATIVE_SOURCE='${wasmToolchain.leanSource}'
              export LEAN_WASM_LIBUV_SOURCE='${wasmToolchain.libuvSource}'
              export LEAN_AR='${pkgs.lib.getBin pkgs.llvm}/bin/llvm-ar'
              node scripts/build-native-ffi-artifacts.mjs --output "$out"
              runHook postInstall
            '';
          };

          managed-binding-artifacts = pkgs.stdenvNoCC.mkDerivation {
            pname = "lean-alpha-managed-binding-artifacts";
            version = "0.0.0";
            src = self;
            nativeBuildInputs = [ pkgs.dotnet-sdk_8 pkgs.jdk22_headless pkgs.nodejs_22 ];
            dontConfigure = true;
            dontBuild = true;
            dontFixup = true;
            installPhase = ''
              runHook preInstall
              node scripts/build-managed-binding-artifacts.mjs \
                --output "$out" \
                --dotnet '${pkgs.dotnet-sdk_8}/bin/dotnet' \
                --javac '${pkgs.jdk22_headless}/bin/javac'
              runHook postInstall
            '';
          };

          wasmtime-c-api = wasmtimeCapi;

          wasi-component-artifacts = pkgs.stdenvNoCC.mkDerivation {
            pname = "lean-alpha-wasi-component-artifacts";
            version = "0.0.0";
            src = self;
            nativeBuildInputs = with pkgs; [ clang nodejs_22 patchelf wasm-tools ];
            dontConfigure = true;
            dontBuild = true;
            dontFixup = true;
            installPhase = ''
              runHook preInstall
              node scripts/build-wasi-component-artifacts.mjs \
                --native '${native-core-artifacts}' \
                --wasmtime '${wasmtimeCapi}' \
                --output "$out"
              runHook postInstall
            '';
          };

          universal-release-bundle = pkgs.stdenvNoCC.mkDerivation {
            pname = "lean-alpha-universal-release-bundle";
            version = "0.0.0";
            src = self;
            nativeBuildInputs = [ pkgs.nodejs_22 ];
            dontConfigure = true;
            dontBuild = true;
            dontFixup = true;

            installPhase = ''
              runHook preInstall
              revision='${builtins.substring 0 40 (self.rev or (self.dirtyRev or "0000000000000000000000000000000000000000"))}'
              node scripts/build-universal-release-bundle.mjs \
                --core '${universal-core-artifacts}' \
                --native '${native-core-artifacts}' \
                --managed '${managed-binding-artifacts}' \
                --wasi '${wasi-component-artifacts}' \
                --output "$out" \
                --revision "$revision" \
                --source-date-epoch '1786261809' \
                --builder 'nix-flake-v1'
              runHook postInstall
            '';
            };

          npm-package = pkgs.stdenvNoCC.mkDerivation {
            pname = "lean-alpha-npm-package";
            version = "0.0.0";
            src = self;
            nativeBuildInputs = [ pkgs.nodejs_22 ];
            dontConfigure = true;
            dontBuild = true;

            installPhase = ''
              runHook preInstall
              node scripts/build-npm-package.mjs \
                --bundle '${universal-release-bundle}' \
                --output "$out"
              runHook postInstall
            '';
          };

          nuget-package = pkgs.stdenvNoCC.mkDerivation {
            pname = "lean-alpha-nuget-package";
            version = "0.0.0";
            src = self;
            nativeBuildInputs = [ pkgs.nodejs_22 ];
            dontConfigure = true;
            dontBuild = true;
            dontFixup = true;
            installPhase = ''
              runHook preInstall
              node scripts/build-nuget-package.mjs --bundle '${universal-release-bundle}' --output "$out"
              runHook postInstall
            '';
          };

          maven-package = pkgs.stdenvNoCC.mkDerivation {
            pname = "lean-alpha-maven-package";
            version = "0.0.0";
            src = self;
            nativeBuildInputs = [ pkgs.nodejs_22 ];
            dontConfigure = true;
            dontBuild = true;
            dontFixup = true;
            installPhase = ''
              runHook preInstall
              node scripts/build-maven-package.mjs --bundle '${universal-release-bundle}' --output "$out"
              runHook postInstall
            '';
          };

          rubygems-package = pkgs.stdenvNoCC.mkDerivation {
            pname = "lean-alpha-rubygems-package";
            version = "0.0.0";
            src = self;
            nativeBuildInputs = [ pkgs.nodejs_22 pkgs.ruby_3_3 ];
            dontConfigure = true;
            dontBuild = true;
            dontFixup = true;
            installPhase = ''
              runHook preInstall
              node scripts/build-rubygems-package.mjs \
                --bundle '${universal-release-bundle}' \
                --output "$out" \
                --gem '${pkgs.ruby_3_3}/bin/gem'
              runHook postInstall
            '';
          };

          wasi-package = pkgs.stdenvNoCC.mkDerivation {
            pname = "lean-alpha-wasi-package";
            version = "0.0.0";
            src = self;
            nativeBuildInputs = [ pkgs.nodejs_22 ];
            dontConfigure = true;
            dontBuild = true;
            installPhase = ''
              runHook preInstall
              node scripts/build-wasi-package.mjs --bundle '${universal-release-bundle}' --output "$out"
              runHook postInstall
            '';
          };

          release-rehearsal = pkgs.stdenvNoCC.mkDerivation {
            pname = "lean-alpha-release-rehearsal";
            version = "0.0.0";
            src = self;
            nativeBuildInputs = [ pkgs.nodejs_22 pkgs.ruby_3_3 ];
            dontConfigure = true;
            dontBuild = true;
            dontFixup = true;

            installPhase = ''
              runHook preInstall
              node --experimental-permission \
                --allow-child-process \
                --allow-fs-read="$PWD" \
                --allow-fs-read='${universal-release-bundle}' \
                --allow-fs-read="$out" \
                --allow-fs-read="$out/*" \
                --allow-fs-write="$out" \
                --allow-fs-write="$out/*" \
                scripts/rehearse-release.mjs \
                  --bundle '${universal-release-bundle}' \
                  --output "$out"
              runHook postInstall
            '';
          };

          php-native-package = pkgs.stdenvNoCC.mkDerivation {
            pname = "lean-alpha-php-native";
            version = "0.0.0";
            src = self;
            nativeBuildInputs = with pkgs; [
              autoconf
              automake
              bash
              clang
              cmake
              git # Required at configure time, as in native-core-artifacts.
              gnumake
              libtool
              libuv
              llvm
              nodejs_22
              openssl
              patchelf
              php82
              php82.unwrapped.dev
              pkg-config
            ];

            dontConfigure = true;
            dontBuild = true;
            installPhase = ''
              runHook preInstall
              export LEAN_NATIVE_HOST_PREFIX='${wasmToolchain.leanHost}'
              export LEAN_NATIVE_SOURCE='${wasmToolchain.leanSource}'
              export LEAN_WASM_LIBUV_SOURCE='${wasmToolchain.libuvSource}'
              export LEAN_AR='${pkgs.lib.getBin pkgs.llvm}/bin/llvm-ar'
              node scripts/build-php-native-package.mjs \
                --manifest poc/lean-link-spike/bindings/php-native.package.json \
                --output "$out"
              runHook postInstall
            '';
          };
        };
        # One layered image per engine the builder entrypoint accepts; see nix/engine-images.nix and
        # the engine-images workflow, which publishes them only when a maintainer asks.
        engineImages = nixpkgs.lib.optionalAttrs (pkgs.system == "x86_64-linux")
          (import ./nix/engine-images.nix {
            inherit pkgs;
            entrypoint = ./containers/builder/entrypoint.sh;
            source = "https://github.com/seanmorris/lean-bridge";
            engines = nixpkgs.lib.getAttrs [
              "component-build-engine" "native-build-engine" "native-build-engine-managed"
              "native-build-engine-jvm" "native-build-engine-rust" "native-build-engine-wit"
              "native-build-engine-full" "npm-effects-build-engine" "php-wasm-build-engine"
            ] x86WasmPackages;
          });
        in
        portablePackages // x86WasmPackages // engineImages);

      apps = forAllSystems (pkgs:
        nixpkgs.lib.optionalAttrs (pkgs.system == "x86_64-linux") {
          component-build-engine = {
            type = "app";
            program = "${self.packages.${pkgs.system}.component-build-engine}/bin/lean-bridge-component-engine";
          };
        });

      checks = forAllSystems (pkgs:
        {
          capsule-graph = self.packages.${pkgs.system}.capsule-graph;
        }
        // nixpkgs.lib.optionalAttrs (pkgs.system == "x86_64-linux") {
          wasm-poc = self.packages.${pkgs.system}.wasm-poc;
          universal-core-artifacts = self.packages.${pkgs.system}.universal-core-artifacts;
          native-core-artifacts = self.packages.${pkgs.system}.native-core-artifacts;
          managed-binding-artifacts = self.packages.${pkgs.system}.managed-binding-artifacts;
          wasi-component-artifacts = self.packages.${pkgs.system}.wasi-component-artifacts;
          universal-release-bundle = self.packages.${pkgs.system}.universal-release-bundle;
          npm-package = self.packages.${pkgs.system}.npm-package;
          nuget-package = self.packages.${pkgs.system}.nuget-package;
          maven-package = self.packages.${pkgs.system}.maven-package;
          rubygems-package = self.packages.${pkgs.system}.rubygems-package;
          wasi-package = self.packages.${pkgs.system}.wasi-package;
          release-rehearsal = self.packages.${pkgs.system}.release-rehearsal;
          php-native-package = self.packages.${pkgs.system}.php-native-package;
        });
    };
}
