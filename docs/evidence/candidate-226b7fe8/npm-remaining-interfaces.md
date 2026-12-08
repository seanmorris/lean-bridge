# The three remaining npm contracts

The [host-Lean job](https://github.com/seanmorris/lean-bridge/actions/runs/48190980611/job/147918396662)
elaborated three ordinary projects at candidate `226b7fe8`. We reviewed their
public declarations before building any release and froze the full interfaces as
[separate author inputs](../../../tests/fixtures/candidate-npm-gap-reviews).
The reviewed files change only public documentation. They retain the compiled
signatures, ownership, effects and protocol identities.

| Project | What the installed package must demonstrate |
| --- | --- |
| Pulls | Four immediate iterators distinguish opening, pulling and closing. Cover independent cursors, early return, exhaustion, typed open and pull failures, and exactly-once cleanup. |
| Workshop | `openCursor` asynchronously yields the application's own meter, not a copied value. Exercise an outstanding pull, failure, early return and cleanup with the threaded runtime. |
| Gauge | `Pair.lead` and `Pair.spare` are application-owned JavaScript meters. Swapping them must preserve their respective object identities. A structural lookalike or the wrong owner must not be accepted. Use the separately built Inspector peer. |

The extractor published one 6,536-byte upload, ID `16231452548`. The
[review script](../../../scripts/review-candidate-npm-gap-interfaces.mjs)
authenticates the upload and its log, checks the original Lean names and
types, and reproduces the frozen files. Run it with a new output directory:

```sh
node scripts/review-candidate-npm-gap-interfaces.mjs build/reviewed-npm-interfaces
```

These interfaces qualify **zero** installed positions. Each of the three
contracts still needs two clean builds on both author routes, exact archives
installed offline, JS and emitted TS before and after relocation, and the
browser page, mounted React component and dedicated worker. Reuse the
unthreaded Wasm toolchain for Pulls and Gauge; Workshop needs the pthread
toolchain. A source check or a Node-only result does not stand in for an
installed browser client.
