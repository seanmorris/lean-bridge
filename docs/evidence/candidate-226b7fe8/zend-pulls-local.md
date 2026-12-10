# PHP-Wasm iterators pass in Zend; their npm archives differ

Two clean builds of each author route produced identical Composer ZIPs and shared-runtime npm packages, but different component npm packages. In each pair, only three component members changed: the Zend extension and the two JSON records containing its SHA-256. The extension differed only in the absolute staging path to `php-wasm/runtime/include/lean/lean.h`. Removing that path from a **comparison** makes the remaining bytes match. The packages were installed and tested unmodified.

The frozen [IO compiler](https://github.com/seanmorris/lean-bridge/blob/226b7fe8db2bfef130b0587bcfabd9b218e1f759/src/build/php-wasm-io-core.mjs#L50) maps its application directory to a stable compiler path but supplies the staged runtime include directory separately. The [copied-profile compiler in the same revision](https://github.com/seanmorris/lean-bridge/blob/226b7fe8db2bfef130b0587bcfabd9b218e1f759/src/build/php-wasm-copied-component.mjs#L201) already supplies a separate `-ffile-prefix-map` for the runtime. A candidate repair should map the IO runtime header path at compile time, then rebuild from different roots and compare the original archives. Rewriting the finished binary or ignoring its hash would not establish reproducibility.

## What passed

The [public PHP caller](../../../tests/fixtures/candidate-zend-pulls/consumer.php) checked ordered values and exhaustion, an early loop exit, a factory error, a step error, a yielded unit, and an ordinary `Err` value followed by `Ok`. Closing an unused cursor twice only closed it once. PHP request shutdown closed the one remaining cursor without an extra pull: Lean's counter went from 1,207 to 1,208.

The original installer checked every delivered file (51 component, 22 runtime, 17 Composer), moved the application, removed the installation feed and cache, and ran the caller in Node and Chromium. It installed both npm tarballs explicitly and supplied the interpreter from an existing installation. The [finding](zend-pulls-local.json) gives both archive hashes for each route. It establishes the package mismatch, not how a consumer resolves dependencies.

### Does installing the component by name work?

Yes. In a [separate install of the same four releases](zend-pulls-named.json), the app's only npm dependency was `php-wasm-ledger@1.0.0`. With the registry shut down and scripts disabled, npm installed the release's exact shared runtime and resolved the required `php-wasm@0.1.0` peer. The only Composer requirement was `lean-bridge/ledger`; Composer brought in `brick/math`. Neither application had to declare the supporting packages. Both the Node and Chromium callers used the interpreter installed **inside the moved app**.

Each release passed all 16 combinations of host, embedded or Composer loading, startup or lazy loading, and strict or weak PHP. The two npm component builds still differed on each author route; the runtime tarballs and Composer archives matched. This is a local reinstall, not evidence of independent hosted production. Neither iterator signature earns release credit.

### Check a proposed repair

Keep the four build handoffs as `a-ordinary-source/release`, `b-ordinary-source/release`, `a-reviewed-ir/release`, and `b-reviewed-ir/release`, each with its original package-set receipt and archives. From the verifier checkout with its npm dependencies installed, provide Node/npm, Composer, Chromium, the upstream `php-wasm@0.1.0` tarball, and a temporary filesystem with at least 1 GiB free. No Lean compiler or author checkout is needed for the reinstall.

```sh
export TMPDIR=/absolute/path/to/scratch
export CHROMIUM_PATH=/absolute/path/to/chromium
node scripts/check-candidate-zend-pulls-install.mjs "$work" "$php_wasm_tgz" result.json
```

The default command authenticates the frozen handoffs. For a successor, add `--pins BUILD_MANIFEST.json TRUSTED_SHA256`. The manifest names the 40-character producer revision and the two package-set receipt SHA-256s for each author route:

```json
{
  "revision": "<producer commit>",
  "routes": {
    "ordinary-source": {"a": "<receipt SHA-256>", "b": "<receipt SHA-256>"},
    "reviewed-ir": {"a": "<receipt SHA-256>", "b": "<receipt SHA-256>"}
  }
}
```

Obtain the manifest digest and both clean-build records from the producer independently of the tested directory. Two copies of one build do not prove reproducibility. The command checks all 64 installed outcomes before comparing the **unchanged** package-set receipts, Composer archives, npm tarballs and extension bytes within each route. Exit 2 means the packages differ despite successful calls; exit 1 means input or execution validation failed. Exit 0 passes this local check only.

## Reproduce

This run used Node 22.23.5, Chromium 151.0.7922.34, the `php-wasm@0.1.0` host and prepared PHP-Wasm compiler inputs with archive SHA-256 `bc1c51f001dc5445c7de098129fa5c1429d7524cee92cdb2bf89298be6b4b694`.

Use the verifier scripts with a clean checkout of producer commit `226b7fe8db2bfef130b0587bcfabd9b218e1f759` including `notices/runtime`. Set the producer's `LEAN_BRIDGE_PHP_INPUTS`, `LEAN_BRIDGE_PHP_EMSDK`, and `LEAN_BRIDGE_LEAN_PREFIX` to its verified compiler inputs, PHP-Wasm Emscripten SDK and pinned Lean installation. Set `CHROMIUM_PATH` to Chromium and `php_host` to the installed `php-wasm@0.1.0` package directory. Node, npm, Composer and verifier dependencies are required. Use an empty, absolute `work` directory with space for the four builds.

```sh
for pass in a b; do
  for route in ordinary-source reviewed-ir; do
    dir="$work/$pass-$route"
    mkdir "$dir"
    node scripts/build-candidate-zend-pulls.mjs "$candidate" "$dir" "$route"
    node scripts/run-candidate-zend-pulls-client.mjs "$candidate" "$dir/release" "$php_host" "$dir/client.json"
  done
done
node scripts/replay-candidate-zend-pulls.mjs "$work" "$work/finding.json"
```

The reviewed route consumes the checked-in [public interface](../../../tests/fixtures/candidate-zend-pulls/public.binding-ir.json). It does not derive its review from the ordinary build in this loop. A fresh run will produce different path and archive hashes while the defect exists. Replaying the **retained** four runs should reproduce the committed finding exactly.
