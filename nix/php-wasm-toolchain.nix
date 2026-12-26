{ pkgs }:

# The Emscripten SDK PHP-Wasm packages are built with. PHP-Wasm pins emsdk 54ef0883, whose
# release table maps 3.1.68 to the binary release below; this derivation unpacks that release and
# its Node exactly as `emsdk install 3.1.68` would, from archives fixed by hash. It is separate
# from the npm toolchain, which uses a newer Emscripten.
let
  emscriptenVersion = "3.1.68";
  emscriptenCommit = "ceee49d2ecdab36a3feb85a684f8e5a453dde910";
  emsdkCommit = "54ef088329e5a329614b3659a579d2ccd31fd621";
  emscriptenRelease = "b52d8c9150dc7d4c8e4a7a08c7a9b4006c9abe49";
  emscriptenArchiveHash = "sha256-HyvLR9hesx2Q+nl7NRMiGtxQ8GVrs38JYqQP0PSfz2o=";
  nodeVersion = "18.20.3";

  emscriptenArchive = pkgs.fetchurl {
    url = "https://storage.googleapis.com/webassembly/emscripten-releases-builds/linux/${emscriptenRelease}/wasm-binaries.tar.xz";
    hash = emscriptenArchiveHash;
  };

  nodeArchive = pkgs.fetchurl {
    url = "https://storage.googleapis.com/webassembly/emscripten-releases-builds/deps/node-v${nodeVersion}-linux-x64.tar.xz";
    hash = "sha256-/9YUfCY7gQFnQtwectxoiFo8qbRB2XRPm3bK02LQzF8=";
  };

  node = pkgs.stdenv.mkDerivation {
    pname = "emsdk-node";
    version = nodeVersion;
    src = nodeArchive;
    nativeBuildInputs = [ pkgs.autoPatchelfHook ];
    buildInputs = [ pkgs.stdenv.cc.cc.lib ];
    dontConfigure = true;
    dontBuild = true;
    dontUnpack = true;
    installPhase = ''
      mkdir -p "$out"
      tar -xJf "$src" --strip-components=1 -C "$out"
    '';
  };

  # The release tree exactly as emsdk installs it. A PHP-Wasm component must come from the same
  # compiler bytes as the prepared runtime it links against (php-wasm-copied-component.mjs
  # compares the recorded hashes of clang, wasm-ld and the emcc scripts), and the runtime the CLI
  # ships was built by `emsdk install 3.1.68`, whose files are this archive's. So nothing here is
  # patched, stripped or re-shebanged: the binaries run with the system loader at /lib64, which the
  # pinned Debian builder image provides.
  upstream = pkgs.stdenv.mkDerivation {
    pname = "emscripten-upstream";
    version = emscriptenVersion;
    src = emscriptenArchive;
    nativeBuildInputs = [ pkgs.xz ];
    dontConfigure = true;
    dontBuild = true;
    dontUnpack = true;
    dontFixup = true;
    installPhase = ''
      mkdir -p "$out"
      tar -xJf "$src" --strip-components=1 -C "$out"
      # emsdk normalizes the release archive's development marker to the selected version.
      chmod u+w "$out/emscripten/emscripten-version.txt"
      printf '%s\n' '"${emscriptenVersion}"' > "$out/emscripten/emscripten-version.txt"
    '';
  };

  # The same layout as an emsdk checkout: upstream/, node/<version>_64bit/ and .emscripten. In
  # place of the checkout's Git metadata it records which emsdk commit and release it reproduces.
  emsdk = pkgs.runCommand "emsdk-php-wasm-${emscriptenVersion}" { } ''
    mkdir -p "$out/node"
    printf '%s\n' '${builtins.toJSON {
      schemaVersion = 1;
      kind = "emsdk-release-archive";
      version = emscriptenVersion;
      emscriptenCommit = emscriptenCommit;
      emsdkCommit = emsdkCommit;
      release = emscriptenRelease;
      sha256 = emscriptenArchiveHash;
    }}' > "$out/lean-bridge-toolchain.json"
    ln -s ${upstream} "$out/upstream"
    ln -s ${node} "$out/node/${nodeVersion}_64bit"
    printf '%s\n' \
      "NODE_JS = '${node}/bin/node'" \
      "LLVM_ROOT = '${upstream}/bin'" \
      "BINARYEN_ROOT = '${upstream}'" \
      "EMSCRIPTEN_ROOT = '${upstream}/emscripten'" \
      > "$out/.emscripten"
  '';
in {
  inherit emsdk node upstream emscriptenVersion;
}
