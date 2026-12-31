# Generated browser clients for Ticket and YAML

**VO #2679 · #2638 · M6 · 30 December 2026**

[Inspect the results offline](report.html) by browser, authoring route and operation. The replay verifies this report against the recorded results.

The [ordinary](evidence/ordinary/browsers.json) and [reviewed](evidence/reviewed/browsers.json) packages passed the same browser page, React and dedicated worker scenarios. The six runs agreed on every operation result and rejection. Each created 18 dedicated workers. These are local experiments on Linux x86-64.

| Browser | Version | Ordinary route | Reviewed route |
| --- | --- | --- | --- |
| Chromium | 151.0.7922.34 | 63 checks and 79 expected rejections | 63 checks and 79 expected rejections |
| Firefox | 153.0 | 63 checks and 79 expected rejections | 63 checks and 79 expected rejections |
| WebKit | 26.5 | 63 checks and 79 expected rejections | 63 checks and 79 expected rejections |

Each installation also caught [seven invalid TypeScript calls](consumer.mts), executed the emitted client and refused 33 invalid package or selection inputs. The [ordinary](evidence/ordinary/installed.json) and [reviewed](evidence/reviewed/installed.json) reports list each refusal.

## What is generated

The generator reads the installed owned v4 Binding IR for the two Wasm components. The [selection policy](selection.mjs) verifies the exact Lean declarations, named types, argument positions, result types, ownership and lifetime anchors. It checks five Ticket declarations and nine YAML declarations. The [generator](generate.mjs) emits the direct ES module, synchronous and asynchronous TypeScript declarations, a worker client and the worker entry point for each domain. A separate runtime package implements common [lifetime](lifetime.mjs) and [worker](channel.mjs) behavior.

The Ticket component supplies the Bundle anchor, primary lease and two field readers. The YAML component parses into a live stream, returns child leases, checks mapping keys and produces new roots through its existing Lean update functions. Raw tagged YAML remains readable, including duplicate and complex keys when named access fails. The browser policy selects those domain operations only. It does not grant a generic dictionary projection or reuse the [Linux v5 selection](../live/README.md).

The two Ticket inputs and ordinary YAML package use the existing Wasm artifacts from the earlier prototype. A [separate reviewed YAML build](yaml/README.md) supplies the second YAML route. Both routes use one exact shared Wasm runtime. The historical Ticket and YAML adapters are absent from the installed browser client and its build.

## Installation and lifetime

The [packager](package.mjs) verifies the component and runtime archives against receipts stored separately in this evidence set. It binds each public selection to the exact component Wasm, source identity, compiler metadata, shared runtime and generated files. Each build produces three new archives. The [installer](install.mjs) verifies their pinned bytes before offline extraction, compares all installed inventories and regenerates the expected public files before importing any client code. The local approvals are unsigned. This model requires trusted evidence, a private installation and a trusted local server. It does not authenticate an arbitrary website.

```js
import { createViews } from "@vo/yaml-browser";

const session = createViews();
try {
  const stream = session.parse("items: [first, second]");
  const first = stream.at(0).get("items").at(0);
  const kept = first.retain();
  stream.dispose();
  console.log(kept.snapshot()); // { kind: "str", s: "first" }
  kept.dispose();
} finally {
  session.close();
}
```

- [Direct calls](page.mjs) test aliases, transfer, reentrant disposal, independent retention, cached reads after closure, exact Unicode keys, multi-document streams, detached snapshots, tagged values, persistent edits and successful calls after failure.
- [Worker tests](scenario.mjs) open actual module workers from bundled entry points. The listener registers before asynchronous Wasm initialization. The worker owns all handles. Each request has a connection nonce, selection identity, request number, receiver and operation. Replies from other sessions and completed requests are ignored. Mismatched operations and components retire the connection.
- Pre-cancelled reads send no message even for a cached hit, miss or scalar. Cancellation in flight rejects the outstanding requests and terminates the worker. The deadline test deliberately withholds a response or lets startup exceed its deadline. It tests retirement behavior. Its timeout is not a performance target. The replacement worker must return 71 after the previous worker returned 42.
- [React tests](react.mjs) mount three effects for each component and delay the middle reply until the new effect is visible. The two expected outputs are `t2` and `t73` for Ticket and `2` and `73` for YAML. Each cleanup closes its local session and worker connection. The harness checks that expired local and remote reads are refused.

The counters cover registered leases and owners. Graceful worker shutdown requires both to reach zero. Timed-out, aborted and malformed connections use explicit termination. These tests do not measure Wasm heap retention or establish support for all 17 profiles.

## Replay

From this directory, use Bash, Python 3, GNU tar and coreutils, util-linux, Node 22.24.0 and npm 10.9.9. The combined ZIP includes both routes under `packages/`. The full replay uses TypeScript 5.9.3, Vite 8.2.1, React and React DOM 19.2.8, Playwright 1.62.1 and its three browser installations. Set `TOOLS_ROOT` to the checkout containing those dependencies. Its default is `/app`. Use `PLAYWRIGHT_BROWSERS_PATH` and `WEBKIT_BIN` for alternate engine locations. The local Linux WebKit wrapper uses the matching Mesa vendor configuration.

```bash
bash run.sh check
bash run.sh install
bash run.sh browser
```

The first command checks the saved results, the reviewed YAML contract and the checksums. It compares the [producer receipt](yaml/evidence/package-set-receipt.json) with the [browser input receipt](evidence/reviewed/yaml.json) after accounting for the producer’s `packages/npm/` directory. It also verifies the actual Wasm digest and regenerates the offline report. Installation regenerates the companion archives twice per route, compares them byte for byte with the recorded archives and removes the producer directories before compiling the clients. Browser mode also runs [the Vite and Playwright harness](run-browser.mjs) on loopback and compares every result with the saved observations. The server and temporary directories are removed on exit. The reviewed Lean producer has its own replay instructions and needs the configured full checkout.
