# Replaying direct Ticket callbacks in PHP-Wasm

The [producer job](https://github.com/seanmorris/lean-bridge/actions/runs/48475040877/job/148908418723) built an ordinary Lean project and a reviewed interface twice each. The PHP callback inspected a borrowed Ticket and returned a different Ticket. The PHP client checked their serials, the no-selection fallback and exception propagation, then made another valid call.

The independent verifier starts from upload `16366699463` (SHA-256 `8231c11de444b4cee28fef18ad7e136b16aee4761e22beaac247d0c45f30d938`). It checks the run, job, tag and upload log; reconstructs the author inputs from the frozen checkout; and regenerates the npm component, shared runtime and Composer ZIP from the archived compiled files. Each regenerated archive must match the original bytes. Consumers install the component by name. They exercise strict and weak PHP in Node and Chromium, with startup and lazy loading, through both the embedded and Composer APIs.

To repeat the check, use Node 22.23.5, npm, Composer 2, the locked Chromium browser and the untouched producer checkout at `226b7fe8db2bfef130b0587bcfabd9b218e1f759`. Set `LEAN_BRIDGE_LEAN_PREFIX` to Lean 4.32.2, `LEAN_BRIDGE_CHROMIUM` to its browser executable and `TMPDIR` to a private directory with at least 2 GiB free. With authenticated GitHub CLI access and the original php-wasm 0.1.0 package available locally, run this from the verifier checkout:

```sh
node scripts/replay-candidate-zend-ticket.mjs \
  "$FROZEN_CHECKOUT" "$PHP_WASM_PACKAGE_DIR" "$PHP_WASM_TARBALL" \
  "$NEW_RECEIPT" "$ORIGINAL_ZIP"
```

The original ZIP path is optional; without it the verifier downloads the authenticated artifact. The output path must not already exist. The [replay receipt](zend-ticket.json) identifies all four builds and the two distinct installed reports: [ordinary](zend-ticket-install-ordinary.json) and [reviewed](zend-ticket-install-reviewed.json). The matrix counts four positions, not 64: callback parameter and callback result on each authoring route. The PHP-Wasm synchronous iterators require separate evidence.
