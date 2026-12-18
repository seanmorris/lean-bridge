# Replay the PHP-Wasm recursive field

This check starts from [the original hosted build](https://github.com/seanmorris/lean-bridge/actions/runs/48467619020/job/148883545524). It does not substitute the local build's packages. Each of the two source builds must match its own repeat, as must each of the two reviewed-IR builds. Comparing the installed reports across all four builds does not require the ordinary and reviewed packages to have the same identity.

From the **verifier checkout**, set the following paths:

- `candidate`: a clean checkout of `226b7fe8db2bfef130b0587bcfabd9b218e1f759` with its locked JavaScript dependencies available.
- `php_host` and `php_tarball`: the unpacked upstream `php-wasm@0.1.0` package and its original npm tarball.
- `LEAN_BRIDGE_LEAN_PREFIX`: the Lean 4.32.2 installation. Use the Node version in the [hosted toolchain record](zend-envelope.json), npm, Composer and Chromium. Set `LEAN_BRIDGE_CHROMIUM` to the browser executable.
- `report`: an absolute path that does not yet exist. Use a writable `TMPDIR` with room for the transient downstream installs.

```sh
node scripts/replay-candidate-zend-envelope.mjs --hosted \
  "$candidate" "$php_host" "$php_tarball" "$report"
sha256sum "$report"
```

The expected SHA-256 is `62ce1979830ae5c22a96d00dc68c90ce1537e5175dcfc1bfb0abe8f34f029e4d`. The verifier reads the original run, attempt, job log and artifact metadata with an authenticated GitHub CLI. To use a saved artifact rather than downloading it again, append its absolute ZIP path. The saved ZIP must still match the authenticated upload.

The verifier reconstructs the package metadata and archives from the original compiled payloads, installs them from a closed local feed, and compares each observed client report with its hosted counterpart. It does not claim to recompile Lean from the binary archive. The credit is for `Recursive.Envelope.tree`, not the entire recursive type family.
