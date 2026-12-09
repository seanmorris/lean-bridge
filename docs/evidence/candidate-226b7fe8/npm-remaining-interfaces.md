# Installed npm iterators and application-owned record fields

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
contracts requires two clean builds on both author routes, exact archives
installed offline, JS and emitted TS before and after relocation, and the
browser page, mounted React component and dedicated worker. Reuse the
unthreaded Wasm toolchain for Pulls and Gauge; Workshop needs the pthread
toolchain. A source check or a Node-only result does not stand in for an
installed browser client.

Workshop now has a [separate installed receipt](npm-workshop-cursor.json):
all five profiles passed, on both author routes. The independent replayer
authenticates the browser upload and repeats the Node and TypeScript calls:

```sh
node scripts/replay-candidate-npm-gap-clients.mjs "$CANDIDATE_CHECKOUT" Workshop 48193527128 147927230525 build/workshop-replay.json
```

The [synchronous producer](https://github.com/seanmorris/lean-bridge/actions/runs/48191923111)
retains Pulls separately from Gauge and its Inspector peer. The
[pthread producer](https://github.com/seanmorris/lean-bridge/actions/runs/48192257573)
retains Workshop. After the selected producer finishes, replay an installation
locally without a browser or compiler:

```sh
node scripts/run-candidate-npm-gap-clients.mjs "$CANDIDATE_CHECKOUT" Pulls build/pulls-local.json --node-only
```

Use `Gauge` or `Workshop` in place of `Pulls` and provide a fresh output
filename. The runner authenticates the upload, compares both clean builds,
then runs JS and emitted TypeScript before and after moving the offline
installation. The hosted consumer job also compares the deployed Wasm bytes
and runs page, React and worker callers in Chromium, Firefox and WebKit.

The [Pulls receipt](npm-pulls.json) and [Gauge receipt](npm-gauge.json)
qualified the other 20 installed positions. The
[synchronous client job](https://github.com/seanmorris/lean-bridge/actions/runs/48194443562/job/147930403145)
published a distinct upload for each package. For a full independent replay,
pass either project name and its own fresh output filename:

```sh
node scripts/replay-candidate-npm-gap-clients.mjs "$CANDIDATE_CHECKOUT" Pulls 48194443562 147930403145 build/pulls-replay.json
node scripts/replay-candidate-npm-gap-clients.mjs "$CANDIDATE_CHECKOUT" Gauge 48194443562 147930403145 build/gauge-replay.json
```
