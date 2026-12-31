# Develop the documentation site

[SMGen](../site-smgen/README.md) renders the published pages. This directory owns the registry, shared styles, React workbenches, and browser checks. Lean algorithms, C bridges, runtime APIs, proof sources, and benchmarks remain in `demos/`.

The site renders the documentation and all registered workbenches, including the squared-rectangle visual construction. Build-and-publish and consumer guides share searchable Markdown, grouped navigation, and previous/next links. Concepts, reference material, and Contributing support those two workflows. Building this site does not publish an algorithm package.

## Develop

Use Node.js 22.22.0 or newer. The Pages workflow pins 22.23.2. Run commands from the repository root and install the locked dependencies:

```sh
npm ci --ignore-scripts
npm --prefix site-smgen ci --ignore-scripts
npm run site:dev
```

For React workbench development only, the legacy development server serves the existing demo artifacts through the same allowlist as the static assembler. If they are missing or stale, run `npm run build:demos` first. Canonical Markdown is compiled before startup; restart the command after changing a guide. TSX and CSS use Vite's development updates.

## Build and check

```sh
npm run site:typecheck
npm run site:test
npm run bootstrap
npm run test:docs
npm run test:docs:proof
npm run demos:verify
npm run site:check
SITE_BROWSERS=chromium,firefox,webkit npm run site:browser
DEMO_BROWSERS=chromium,firefox,webkit npm run demos:browser
```

Install the audit browsers with `npx playwright install --with-deps chromium firefox webkit`. `CHROMIUM_PATH` can select an existing Chromium binary. Browser checks serve the assembled artifact themselves; they do not require a running development server.

`demos:verify` runs the proof builds, differential suites, and benchmark regression checks. `site:test` covers the content pipeline, copy allowlists, staged publication, proof services, benchmark teardown, workbench models, and scoped controller ownership. Browser checks add no-JavaScript guides, direct loads, navigation, exact-text editing, IME, dragging, animated flow, proof failure recovery, and repeated resource cleanup.

`test:docs` checks copyable author files against the maintained fixture, theorem metadata, public consumer imports, numeric input guards, and a local demo-API example against the compiled solver. `test:docs:proof` uses the pinned Lean version and commit to check the tutorial theorem, require an empty axiom set, and reject changed-implementation and `sorry` variants. It reads the fixture and passes mutations through stdin without changing source files. Pages CI runs both commands after toolchain bootstrap.

Full author and installed React/worker acceptance are described in [Build example packages and run checks](../docs/contributing/testing.md). Those checks use the author toolchain and the exact archives produced by the author acceptance run. Neither check publishes a package.

## Static publication

Follow [Publish the documentation and demos](../docs/contributing/github-pages.md) to choose the hosting base, assemble and preview `build/github-pages`, check the artifact, and review Pages deployment. The assembler stages a complete site before replacing the previous output. Its unsigned build identity is separate from package-release authorization.

## Claim ownership

| Area | Canonical document |
| --- | --- |
| Project goal, benefits, examples, selected measurements, and current support summary | [Project README](../README.md) |
| Architecture requirements and decisions | [Architecture index](../docs/architecture/README.md) |
| Executed commands, measurements, artifact identities, and limitations | [Evidence index](../docs/evidence/README.md) |
| Versioned downstream support states and blockers | [Consumer support contract](../docs/consumer-support.v1.json) |
| Current implementation inventory | [Status](../docs/status.md) |
| Long-term direction | [Vision](../docs/vision.md) |

The root README is a landing page. It links to canonical records and selects current evidence; raw inventories and test logs belong in the detailed records. Follow the [contributor workflow](../CONTRIBUTING.md#contributor-workflow) when behavior changes so implementation, contracts, evidence, and guides stay consistent.

## Style and references

The [roadmap](../docs/roadmap.md) explains what readers can use today, what they can try experimentally, and what may change. Link to language guides for examples and keep build logs and test counts in the evidence records. Describe the feature or constraint directly. Readers should never need an internal task number, a developer’s name, or a chat transcript to understand a guide.

Keep the details a reader needs to make a choice. For example, a guide that recommends retaining a child View should explain which owner can close, which session must remain open, and when a snapshot would be simpler. In a worked example, include enough setup to run it and the result the reader can check. Link to a longer procedure when the setup would interrupt the explanation.

Follow the [documentation checklist](../CONTRIBUTING.md#documentation-changes). Use project URNs for identifiers; no project web domain is assumed. Use repository-relative links in committed Markdown. Keep examples on public generated APIs and omit private ABI names, raw pointers, and internal transport imports.

Evidence pages should identify the command, environment, source revision, artifacts, result, and limitation. A design expectation belongs in architecture; a command that passed belongs in evidence. Do not write future intent as an observed result. Link to raw measurement and acceptance records rather than translating them into vague claims.

Run `npm run test:docs` before committing. The documentation test checks local links, forbidden workspace paths, punctuation, support-table consistency, and public example boundaries.

## Content and ownership

- `site/reference/` contains the reviewed templates for generated CLI, npm API, type, and algorithm reference pages. The same command generates each consumer guide's `Type conversions` section from `docs/type-surface.v1.json`, including both PHP transports in one guide and separate Java/Kotlin profiles. Run `npm run docs:reference:write` after changing a template or its source contract. `npm run docs:reference` compares the generated Markdown without writing; site generation runs this check automatically.

The npm API examples use compiler-captured fixtures in `tests/fixtures/documentation/package-api/`. After changing their Lean source, run `node scripts/capture-reference-apis.mjs --write` with a working compiler backend, review the API diff, then regenerate the references. Omit `--write` to check the captures against fresh public analysis. CI also compares them with the Binding IR in the compiled npm bundles. These captures contain no artifact-bound assurance claims.
- `scripts/generate-type-docs.mjs` owns only the `Type conversions` section, ending at the next guide heading. Installation commands, runnable snippets, Alpha's worked API, and raw-source workflows remain hand-maintained. Edit audited observations and conversion notes in the inventory instead of changing a generated table. New claims require evidence for their exact profile, source path, and position.
- The reference generator uses actual CLI help and result schemas, emitted TypeScript declarations, the scalar capability list, and each algorithm's adapter exports and proof receipt. It rejects selected theorems missing from a receipt and Lean sources whose hashes differ. The downstream support table remains owned by `docs/consumer-support.v1.json` and its existing checked guide.
- Concept examples for Dijkstra, flood fill, and prepared ownership execute against the maintained compiled adapters in `npm run test:docs`. The [prepared-package reference check](../docs/contributing/testing.md#reference-package-examples) also runs the documented imports from installed archives in Node and three browser engines.
- `registry.mjs` maps the existing demo manifest and canonical Markdown sources to public routes. Register each canonical source once; compatibility pages use separate Markdown sources and remain outside primary navigation and search.
- `app/routes/guides/` and the generated MDX in `build/site-content` serve the legacy React development shell. `site:test` runs the shared source and reference checks.
- `site:build` creates a separate SMGen preview. `demos:site` builds the Pages deployment in `build/github-pages` using the registered Markdown, templates, and raw demo artifacts.
- Source-relative Markdown links become documentation routes or revision-pinned GitHub links. Unknown images, raw HTML, private paths, untracked source links, and broken fragments fail generation.
- Documentation search loads its separate index only on use. Prose pages do not import or request a Wasm runtime. The initial JavaScript budget is 8 KiB gzip per landing or documentation page.
- `site-smgen/navigation.mjs` retains desktop rail position in tab-scoped storage. Mobile navigation leaves it intact. When storage is blocked, a guide click can still transfer the offset to the next guide.
- `site-smgen/templates/page.smgen.php` renders the shared header. `site:browser` checks its layout and links across all demos and tests guide-rail scroll restoration.
- `app/components/ProofViewer.tsx` owns source loading and controls. Framework-neutral proof services verify hashes and construct checker payloads; legacy pages use the same services.
- `BenchmarkPanel.tsx` owns one scoped controller and prepared solver. The controller owns metric and histogram leaves. Unmount disposes observers, listeners, animation frames, and prepared handles.
- Each React route supplies its benchmark copy and summary projection; workload modules and sample counts stay unchanged. `app/components/demo-page.css` supplies shared proof, receipt, and benchmark styling.
- `WorkbenchHost.tsx` mounts the Dijkstra, flood-fill, percolation, topological-sort, Aho–Corasick, LRU, A*, Tarjan, and token-bucket controllers. React renders their page markup and shared proof and benchmark scaffolds. Scoped controllers own drawing surfaces, uncontrolled editor inputs, and result leaves. No workbench uses an iframe or injects a complete HTML page.
- `demos/shared/workbench-scope.mjs` owns controller listeners, frames, timers, observers, and prepared handles, including handles that resolve after unmount. Input snapshots contain only cloneable model data and survive client navigation in page memory. Restored playback stays paused. A failed module or Wasm load exposes a retry button.
- `workbench-browser-check.mjs` checks editor state, restored pages, repeated navigation, native handle balance, and bounded scratch storage. `workbench-recovery-check.mjs` checks failed downloads and pending route changes. Both run as part of `site:browser`; `WORKBENCH_BROWSERS=chromium,firefox,webkit` selects all lifecycle engines when running that check directly against a served site.
- Myers keeps exact text, selections, mode, and history in page-memory across React routes. History retains at most 100 edits or 8 MiB per editor, dropping oldest history before current text. A reload starts fresh. The Wasm initialization promise remains cached for the browser document; prepared handles do not survive route departure.
- Sweep-and-prune retains scene inputs, seed, axis, and selection across React routes. Dinic retains capacities and selected edge. Leaving either route stops its animation and cancels pending work. A full reload restores the default example. Each visited algorithm keeps its own initialized Wasm module for the browser document; prepared handles are released separately.

Every old `/lean-<algorithm>/` address redirects to `/demos/lean-<algorithm>/`, preserving query and fragment in JavaScript and providing normal no-JavaScript links. Raw sources, loaders, Wasm, and receipts remain at their original addresses. Local source-preview pages also remain usable.

The [migration plan](../docs/architecture/react-documentation-site-plan.md) tracks the React ports and deeper author, consumer, publishing, reference, and concept work.
