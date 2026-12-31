# Read a Ticket through a scoped View

Use this experimental JavaScript companion when you need several reads of the
same primary Ticket. It wraps the installed `@owned/borrows` example. Existing
bindings and copy operations work unchanged. The [YAML companion](../lean-yaml/views/README.md)
uses the same [lifetime checks](../shared/view-scope.mjs).

## Choose a lifetime

| Need | Operation | Lifetime |
| --- | --- | --- |
| Repeated live reads | `scope.primary()` | Until the scope closes or its Bundle anchor expires |
| Independent live reads | `child.retain()` | Until you dispose the retained owner or its runtime retires |
| Plain data | `child.snapshot()` | Detached JavaScript fields that survive shutdown |

Save this example as `example.mjs` in the consumer directory described below.

```js
import api from "@owned/borrows";
import { ticketViews } from "./demos/ticket-views/api.mjs";

const views = ticketViews(api);
const ticket = api.newTicket(42n, "north");
const bundle = api.copyValue({
  primary: ticket.get(), spare: { tag: "none" }, peers: [], history: [],
  payload: { count: 0n, bytes: new Uint8Array() }
}, { resultOf: "echoRecord" });

let retained, copy;
try {
  const scope = views.open(bundle);
  try {
    const child = scope.primary();
    console.log(child.serial(), child.label()); // 42n north
    retained = child.retain();
    copy = child.snapshot();
  } finally {
    scope.dispose();
  }
  bundle.dispose();
  console.log(retained.serial()); // 42n
} finally {
  retained?.dispose();
  bundle.dispose();
  ticket.dispose();
  api.close();
}
console.log(copy); // { serial: 42n, label: "north" }
```

Opening a scope calls `primary` once. Repeated calls to `scope.primary()` return
the same borrowed child. Each `serial()` or `label()` passes the live Ticket
back to Lean. A snapshot performs both reads and returns a fresh object.
Mutating the copy cannot edit the Ticket.

Closing a scope releases only its child lease. Other scopes and the caller's
Bundle stay usable. Closing the last shared Bundle root, consuming it, or
retiring its runtime expires the child. A stale read throws. Calling
`dispose()` twice on a scope or retained owner returns `false` the second time.
Keep live references in their original worker. Send copies to another worker.

## Read a label by serial number

To read the label only when the serial number matches, add this function
to the example above and call `labelFor(bundle, 42n)` before closing the
Bundle. The `finally` block releases the child even if a read throws.

```js
function labelFor(bundle, serial) {
  const scope = views.open(bundle);
  try {
    const ticket = scope.primary();
    return ticket.serial() === serial ? ticket.label() : undefined;
  } finally {
    scope.dispose();
  }
}
```

## Build and install the example

[Set up the author tools](../../docs/lean/setup.md) with Node 22.24 or newer.
Run these commands from the repository root. Change `ordinary` to `reviewed`
to build from reviewed Binding IR. Use a fresh temporary directory for
each build because both use the same Lean declarations and package name.

```sh
work=$(mktemp -d)
node demos/ticket-views/stage.mjs ordinary "$work/project"
node scripts/lean-bridge.mjs build --project "$work/project" --target npm --output "$work/release"
mkdir -p "$work/app/demos/ticket-views" "$work/app/demos/shared"
cp demos/ticket-views/{api.mjs,api.d.mts,installed.mjs,consumer.mts,benchmark.mjs} "$work/app/demos/ticket-views/"
cp demos/shared/{view-scope,node-benchmark,browser-benchmark}.mjs "$work/app/demos/shared/"
printf '{"private":true,"type":"module"}\n' > "$work/app/package.json"
(
  cd "$work/app"
  npm install --offline --ignore-scripts --no-audit --no-fund ../release/packages/npm/*.tgz
  node demos/ticket-views/installed.mjs
  node demos/ticket-views/benchmark.mjs
)
node_modules/.bin/tsc --strict --noEmit --target es2022 --module nodenext "$work/app/demos/ticket-views/consumer.mts"
```

The installed check also exercises aliases, consumption inside a callback,
retention, and failed calls. The benchmark compares eight fresh leases with
eight calls on one child. Both timers include acquisition and disposal.
The reported medians and p95s are per eight-read cycle. Measure the application
separately before predicting an end-to-end speedup.

## Local measurements

On 29 December 2026 we tested the ordinary and reviewed Ticket packages
at revision `81450fe`. Each comparison used nine fresh processes per route
and client. Both paths called Lean for every serial number and included
setup and disposal of the child leases.

| Client | Median speedup for eight reads on one child |
| --- | --- |
| Node.js with JavaScript and compiled TypeScript | 2.67–2.80× |
| Chromium, Firefox, and WebKit | 2.00–3.00× |

The ranges span the median paired ratios for the clients and routes in
each row. Both paths read the serial number eight times. The scoped path
saves seven acquisitions and seven releases, so the ratios tell you little
about a caller that reads a Ticket only once.

The repository includes [the benchmark](benchmark.mjs) but no per-process
samples for this run. To compare with your application, time a complete
cycle with its usual number of reads. Browser clock resolution and machine
load affect these timings.

The [YAML comparison](../lean-yaml/README.md#plain-values-and-live-views)
included parsing and cleanup of the same 32-key document. A View was faster
when selecting one key. Copying was faster when reading all 32. Measure the
keys your application reads before choosing between the two.
