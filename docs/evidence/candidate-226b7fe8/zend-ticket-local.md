# Direct PHP-Wasm resource callbacks: local result

The public PHP caller gives Lean a `Ticket` and a callback of type `Ticket → Ticket`. The callback reads the borrowed ticket and returns a different one. Lean reads the returned ticket’s serial. This exercises a resource directly, not a record with a resource field.

The input/reply serial pairs were `0 → 42` and `71 → 4294967295`. The recovery ticket had serial `800`, so returning either the input or the fallback would have failed the check. The caller then threw a specific PHP exception, checked that the same object came back, and completed another exchange using the still-valid tickets.

On frozen candidate `226b7fe8db2bfef130b0587bcfabd9b218e1f759`, the ordinary Lean build and the independently reviewed IR build each reproduced their own receipt and all three archives in a different directory. The two routes shared a runtime; their component and Composer archives were distinct. Each downstream application declared only `@example/tariff-quotes` in npm and `example/tariff-quotes` in Composer. npm resolved the runtime and the interpreter after the private registry was shut down. The relocated installations ran on Node and Chromium, with startup and lazy loading, strict and weak PHP, and the embedded and Composer autoloaders.

All **64 configurations** passed. The [summary](zend-ticket-local.json) identifies the archives and checksums; the [ordinary](zend-ticket-local-ordinary.json) and [reviewed](zend-ticket-local-reviewed.json) reports record the individual observations. The summary SHA-256 is `0c72c21c47f80a28c48866f3a36727e7b2293219ca211903f48d8014531e7802`. These are **local results**. They do not add four cells to the hosted release ledger.

To repeat the check, start with the [workflow’s pinned compiler inputs and interpreter](../../../.github/workflows/candidate-zend-ticket.yml). Set `candidate` to the clean frozen checkout, `host` to the installed upstream `php-wasm@0.1.0`, and `php_tarball` to its original npm archive. Run from the verifier checkout using Bash:

```bash
out=$(mktemp -d)
pairs=()
for route in ordinary reviewed; do
  for pass in first second; do
    dir="$out/$pass-$route"
    mkdir "$dir"
    node scripts/build-candidate-zend-ticket.mjs "$candidate" "$dir" "$route"
    node scripts/run-candidate-zend-ticket.mjs "$candidate" "$dir/release" "$host" "$php_tarball" "$route" "$dir/consumer.json"
    pairs+=("$dir/release" "$dir/consumer.json")
  done
done
node scripts/check-candidate-zend-ticket.mjs "$out/verified.json" "${pairs[@]}"
```

The checker compares repeat builds from the same machine. A hosted machine need not produce the same bytes as this local run; release credit requires its own original upload, repeat and independent replay.
