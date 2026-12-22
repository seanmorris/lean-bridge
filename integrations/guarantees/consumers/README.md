# Check installed npm packages

These clients use JavaScript, so TypeScript cannot catch a mistake before a call runs. Each example imports the public package and its `/checked` entry. Start with [intervals.mjs](intervals.mjs): the user edits the form, but the calculation still uses the endpoints they checked.

| Client | What to look for |
| --- | --- |
| [Intervals](intervals.mjs) | A bad endpoint reports its row and column. A copied token or one from a second module instance cannot authorize a call. |
| [Borrow](borrow.mjs) | A retained ticket survives a transfer. A borrowed view expires with its owner. |
| [Transfer](transfer.mjs) | A rejected input leaves the ticket usable. A successful transfer consumes it once. |
| [Callback](callbacksubtypes.mjs) | Checking a callback does not run it. A bad reply fails at call time, and the next valid call succeeds. |

## Reproduce the checks

From the repository root, use Node 22, npm, a configured component build backend, and the prepared JavaScript runtime containing `main.mjs` and `main.wasm`. Choose a new output directory. The build creates four ordinary packages from export settings and four from reviewed interfaces.

```sh
export LEAN_BRIDGE_RUNTIME_ROOT="$PWD/build/gallery/runtime"
clients=integrations/guarantees/consumers
out=build/npm-consumers
node "$clients/build.mjs" "$out"
node "$clients/install.mjs" "$out" "$LEAN_BRIDGE_RUNTIME_ROOT"
node "$clients/node.mjs" "$out"
```

The installer verifies the receipts, installs offline with lifecycle scripts disabled, moves each client, and compares installed files with the handoff. The last command checks all eight clients and writes `node-javascript.json` only if they all pass.

[Recorded results](node-evidence.json) identify the archives, receipts, declarations, checks, and Lean evidence used in this run. The components were built with pinned local Lean and Emscripten through the test transport. This run checks installed behavior, not isolation in Nix or Docker. Compare the identities from your own build; changing the toolchain or source can change the hashes.
