# PHP-Wasm iterators pass in Zend; their npm archives differ

Two clean builds of each author route produced identical Composer ZIPs and shared-runtime npm packages, but different component npm packages. In each pair, only three component members changed: the Zend extension and the two JSON records containing its SHA-256. The extension differed only in the absolute staging path to `php-wasm/runtime/include/lean/lean.h`. Removing that path from a **comparison** makes the remaining bytes match. The packages were installed and tested unmodified.

The frozen [IO compiler](https://github.com/seanmorris/lean-bridge/blob/226b7fe8db2bfef130b0587bcfabd9b218e1f759/src/build/php-wasm-io-core.mjs#L50) maps its application directory to a stable compiler path but supplies the staged runtime include directory separately. A candidate repair should map the runtime header path at compile time, then rebuild from different roots and compare the original archives. Rewriting the finished binary or ignoring its hash would not establish reproducibility.

## What passed

The [public PHP caller](../../../tests/fixtures/candidate-zend-pulls/consumer.php) checked ordered values and exhaustion, an early loop exit, a factory error, a step error, a yielded unit, and an ordinary `Err` value followed by `Ok`. Closing an unused cursor twice only closed it once. PHP request shutdown closed the one remaining cursor without an extra pull: Lean's counter went from 1,207 to 1,208.

The installer checked every delivered file (51 component, 22 runtime, 17 Composer), moved the application, removed the installation feed and cache, and ran the caller in Node and Chromium. Each of the four builds passed all 16 combinations of host, embedded or Composer loading, startup or lazy loading, and strict or weak PHP. These are local results, not an independent hosted reinstall. The [finding](zend-pulls-local.json) gives both archive hashes for each route; neither iterator signature earns matrix credit.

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
