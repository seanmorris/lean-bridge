# A WIT callback can return either of two equal-valued guest objects

The [local receipt](wit-exchange-local.json) records 24 calls through the installed
Workshop runner: two independent builds × two author routes × two callback
providers × three values. Both builds produced byte-identical distributions.
The reviewed route used the binding IR from the [original reviewed Workshop
archive](../wit-host-object-positions-20261126/reviewed.json), not a copy of the
ordinary build's outputs.

Each call creates two different guest-owned boxes holding the same value:
0, 2³¹, or 2³² − 3. The caller first checks the declared error 17 from
`choose(box, false)`, then calls the successful branch and `identity`
on that same box. It passes the box and a retained callback to `relay`.
Both providers refuse the first invocation with a guest-owned member
error. The caller awaits the future, checks the typed callback-error
variant, releases the error, and retries on the same registration while
both captures are still live. This time one callback returns its input;
the other returns the second box. The caller reads the value, compares the returned
object with both originals using the defining guest's identity operation,
and checks that both callback captures were released. The two valid
outcomes are distinguishable even though the values are equal.

The runs used GCC 12.2, glibc 2.36, Lean 4.32.2, Node 22.23.5, wasm-tools
1.245.1, and the pinned Wasmtime 51.0.0 C API. The caller was built from
the installed world, then executed with the relocated `bin/workshop-run`,
no author tools on PATH and no loader overrides. To repeat with the
[publisher tools](../../publish/wit-wasi.md) and a clean frozen checkout:

```sh
for round in first second; do
  node scripts/build-candidate-wit-exchange.mjs "$CANDIDATE_CHECKOUT" "$PARENT/$round"
  node scripts/run-candidate-wit-exchange.mjs "$CANDIDATE_CHECKOUT" "$PARENT/$round" "$PARENT/$round/client.json"
done
diff -qr "$PARENT/first" "$PARENT/second"
```

The [independent hosted receipt](wit-exchange.json) covers the public
object parameter, result, callback parameter and callback result on the
two source routes. To verify it with an authenticated GitHub CLI, repeat
the replay against the original upload (omit the ZIP argument to download it):

```sh
node scripts/replay-candidate-wit-exchange.mjs "$CANDIDATE_CHECKOUT" "$PARENT/replay.json" "$ORIGINAL_UPLOAD_ZIP"
```
