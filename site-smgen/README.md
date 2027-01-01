# Lean Bridge on SMGen

SMGen builds the published documentation and gallery. Demo pages start
from server-rendered HTML. Navigation uses ordinary document loads.
From the repository root, `npm run demos:site` stages `build/github-pages/`;
`npm run site:check` audits that exact output. The preview commands below
use a separate `site-smgen/dist/` so they never replace the Pages candidate.

## Preview locally

Use a Git checkout with Node.js 22, PHP 8.1+ with YAML and XMLWriter, Pandoc,
Bash, GNU findutils, and Chromium.
Install the repository dependencies once with `npm ci`
if they aren't already installed. Then, from the repository root:

```sh
npm --prefix site-smgen ci --ignore-scripts
export $(node site/deployment-env.mjs)
npm --prefix site-smgen run build
npm --prefix site-smgen test
npm --prefix site-smgen run preview
```

Open the loopback URL printed by the preview server. The `export` line builds
for the published address in `site/deployment.mjs`. Skip it in a new shell to
build at the domain root. Rerun the build after
editing sources. The social card build and tests use `CHROMIUM_PATH`, system Chromium at
`/usr/bin/chromium`, or Playwright's Chromium (`npx playwright install chromium`).

When local commits haven't been pushed, append `-- --preview-links` to the
build command to link to the branch's last fetched upstream revision on GitHub.
The preview still renders the local guides. Its footer identifies both revisions.
If a linked file exists only locally, omit the flag to inspect the new guide.
Pages builds pin links to the exact build commit. A preview with different link
and build revisions cannot be packaged for deployment.

## Files to edit

- Edit guides in their original Markdown files. The route list, navigation
  order, and demo metadata come from `../site/registry.mjs`.
- The performance guide is generated from three successful consumer runs and
  one successful performance run. Update the prose in `site/benchmark-results.mjs`.
  From the repository root, with GitHub CLI access to Actions artifacts and
  `unzip` installed, run `node scripts/import-benchmarks.mjs PERFORMANCE_ID CONSUMER_ID_1 CONSUMER_ID_2 CONSUMER_ID_3`.
  Use the numeric run IDs while their artifacts are still available. Review
  and commit both `docs/evidence/benchmark-runs.json` and
  `docs/concepts/benchmarks.md`. Site builds use the saved results offline.
- Edit the static layout in `templates/`. SMGen and Pandoc render the guides.
  `guides.mjs` preserves link targets and highlights code at build time.
  Guides work without JavaScript. Search loads its index on demand.
- The verified data guide adds a form from `constraints/form.html`. Its first
  action loads `playground.mjs`; only a well-formed submission loads Wasm.
  This copied-record package uses the standard runtime, separate from the
  gallery's specialized runtime. The site checks the source and bundle hashes
  in `package-info.json` before copying the files.
  To rebuild it, create an empty work directory outside the checkout. Copy
  `Constraints.lean`, `lakefile.toml`, `lean-toolchain`, and
  `lean-bridge.exports.json` from `site-smgen/constraints/` to its `source/`
  subdirectory. From the repository root, run the following with
  `work` set to that directory's absolute path. Use the ordinary browser
  runtime from `bash scripts/build-lean-link-spike.sh`, not the specialized
  gallery runtime. The build produces the component; the second command
  packages that component and its runtime for npm.

  ```sh
  export LEAN_BRIDGE_RUNTIME_ROOT="$PWD/build/lean-link-spike/lazy"
  lean-bridge build --project "$work/source" --target npm --output "$work/release"
  node scripts/build-component-npm-package.mjs \
    --bundle "$work/release/bundle" --runtime "$LEAN_BRIDGE_RUNTIME_ROOT" \
    --output "$work/release/packages/npm"
  node demos/package-bundle.mjs --constraints "$work"
  ```

  The bundler verifies the handoff, installs both local archives offline,
  and runs `constraints/example.mjs` before writing the browser assets.
  When the shared files change, rebuild the [YAML guide](../integrations/l4yaml/README.md)
  with the same runtime. Its bundler checks both files byte for byte.
  Retire the old loader and Wasm together after checking every guide bundle.
- `links.mjs` adapts SMGen’s hover and mouse-down behavior for internal
  pages. A 75 ms hover hints that the browser should fetch the HTML, unless
  the connection reports data saving or 2G. External web links and links to
  non-HTML files open in a new tab even without JavaScript, except for
  screenshots. Those open in a dialog with a 1:1 zoom control or link
  directly to the image when JavaScript is off. Shortcuts,
  downloads, and same-page fragments keep their native behavior.
- Edit what each demo says about itself in `../site/demo-presentation.mjs`:
  its name, what it applies to, what the demo's application does, what it
  asks Lean for, what Lean proves, its gallery group, and the home page picks.
  `templates/gallery.php` lays out the gallery and the home page from it.
- Edit the worked explanations, costs, mistakes, and related demos in
  `algorithm-notes.json`. Each key is a registered demo slug. The walkthrough
  and proof come from the staged artifacts, not from these notes. The
  browser checks the proof receipt independently when it comes into view.
- Search titles are separate from navigation labels. `build.mjs` selects
  them and `browser.mjs` draws the social cards. `npm run site:check` checks
  the static HTML and the cards, then exercises the hydrated pages.
- On routes with a `WorkbenchHost`, `controller.mjs` attaches the controller
  directly to the static controls. React loads only as the proof approaches
  the viewport. Keep the rest of those pages usable as HTML. Routes with
  React-owned controls use `hydrate.mjs` for the entire demo. The build checks
  the selected client against the rendered markup. The controller's initial
  UI budget is 18 KiB gzip, including the assistant loader but excluding
  algorithm modules and the Lean runtime.
- Demo pages derive two Wasm hints from the installed package record.
  `preload.mjs` activates them after first contentful paint only if the
  workbench is still loading. Otherwise the package loader handles both
  requests. Keep worker-only demos such as backoff out of this path:
  the worker cannot rely on the document's preload cache. Check for
  duplicate downloads on both cold and warm visits.
- Every gallery card shows its demo. After changing how a workbench looks,
  run `node site-smgen/thumbnails.mjs` against a fresh preview build, review
  `thumbnails/`, and rebuild. Name slugs to recapture only those demos. A demo
  without a thumbnail fails the build.
- The homepage shows Monaco 0.52.2 reading the installed
  `@lean-bridge/dijkstra` declarations. To refresh both themes, build a copy
  of the Dijkstra example with that npm target name. Install the component
  and runtime archives alongside `monaco-editor@0.52.2`, then run
  `node site-smgen/editor-shot.mjs /path/to/node_modules`. The script checks
  the import, highlights `weights`, and captures the call at 690 × 348 CSS
  pixels and 2× resolution. The site serves the screenshots without loading Monaco.
- The home hero shows the bridge model `hero/lean-bridge.glb` beside the
  text where the page is at least 1040 px wide. A theme-matched picture
  appears first. Moving the pointer over the hero loads `hero-model.mjs`
  except over links, on touchscreens, or with reduced motion. It draws the bridge
  with WebGL and no library: flat colors under one sun, ink lines on hard
  edges, and a turn of a few degrees toward the pointer. Dragging the model
  sideways spins it to any angle; it eases back to the poster's angle when
  the pointer leaves it. Seen nearly face on, the deck is wider than the
  frame, so the model is drawn up to 6 percent smaller to fit. The cables, rails,
  balusters, and trim are each drawn as a line that fills every pixel by
  the share it covers, so they do not flicker as the model turns. Without
  script or WebGL the figure shows `hero/lean-bridge-dark.webp` or
  `hero/lean-bridge-light.webp`. After changing the model or how it is
  drawn, run `node site-smgen/hero-pictures.mjs` against a fresh preview
  build, review `hero/`, and rebuild.
- Two of the home page's evidence blocks show code read from the repository
  at build time: the hashes recorded in
  `../demos/lean-backoff/runtime/package-info.json`, and the backoff demo's
  `ceiling` and its theorem `bounded`. The build fails if either no longer
  matches, so the page cannot show a hash or a theorem the site does not
  check. The interval example is written into `templates/gallery.php`.
- Edit interactive demos in `../site/app/`. Only demo pages load React.
  `app/components/DemoIntro.tsx`, `PackageUsage.tsx` and `DemoNav.tsx` are
  the shared page frame; `demo-frame.css` states its color rule.
  The build uses the existing styles and prebuilt WebAssembly runtimes.
  It checks Lean source hashes against the receipts; it does not recompile
  Lean or create new proof evidence.
- The site has a dark and a light theme. The class on the root element,
  `dark` or `light`, selects one. The script in `../site/theme.mjs` runs in
  the page head: it applies the visitor's stored choice, or the system
  setting when there is none, and switches when the header button is
  clicked. Without script the page is dark.
- Dark is the base. Its palette is the first rule of `../site/app/styles.css`,
  and a rule that reads `var(--site-…, value)` names its dark value there.
  The light theme is one block in that file. It redefines the palette and
  sets each `--site-…` token, so add a light color there and nowhere else.
- A demo's stage (`.theme-lab`, `.tutte-lab`, `.lab`) is a dark panel in both
  themes. Every other block of a demo page follows the theme. A new block
  on a demo page is light by default; a new kind of stage needs its class
  added to the selectors in `styles.css` that name the stages.
- Every color inside a stage comes from the stage palette, the `--stage-…`
  tokens in `../site/app/styles.css`: twelve slates, six accents (coral,
  gold, mint, teal, sky, violet) in six shades each, and ink, white, and
  shadow. A stage stylesheet writes `var(--stage-…)`, or `color-mix()` of
  one with `transparent` for a translucent color, and no color of its own.
  A demo script may hold a color only if it is one of the palette's values.
  `../site/stage-palette.test.mjs` fails on any other color. To change a
  shade, change the token, and the same hex value wherever a script has it.
- Guide code blocks carry a `syntax-…` class per token instead of Shiki's
  inline color, so the stylesheet can color them in both themes. The build
  fails on a token color that has no class.
- `check.mjs` exercises all guides and demos in Chromium, tests the generated
  search index, and checks the Pages inventory for clean builds.
  `check-theme.mjs` tests the theme switch.

## Guide search

SMGen invokes the pinned local `smgen-search` command to build `search.bin`
from current guides. No full-text JSON index ships. The first focus on the
search field fetches the binary index and reader in parallel. With data
saving enabled, typing starts the fetch instead.

Titles and aliases use the existing language-aware ranking, including short
names such as C, C#, and JS. To add a synonym, edit the guide's `searchAliases`
in `../site/registry.mjs`. Body search checks all normalized query terms against
per-guide Bloom filters. It can return an occasional false positive and does
not require an exact phrase. Results link only to the registered guide routes.

## Ask Lean Bridge

Every page loads the [smgen-assistant](https://github.com/seanmorris/smgen-assistant)
launcher. Its answers cite only current guides, even when opened from the
home page, a demo, or a legacy page. The build reads the same Markdown as
search after the renderer assigns final heading IDs. Configure
the prompt and model in `.smgen-assistant.yaml`.

Open the assistant in the lower right to load the documentation. iPhone and
iPad browsers answer with matching excerpts and source links without WebGPU
or a model download. Their panel follows the visible viewport when the
keyboard opens. On other compatible WebGPU devices, the first question
downloads the model (about 880 MB) from the model host.

Questions and answers stay in the browser. Search and ordinary links work
without WebGPU. Browser checks validate canonical citation URLs and exercise
phone answers, keyboard-sized viewports, and reopening the panel without
downloading a model. Real iPhone Safari verification remains a release check.

## Discovery and updates

Edit guide summaries in `descriptions.json` using the registry ID. Demo
summaries come from `../demos/manifest.json`. The build shares these summaries
across page descriptions, Open Graph, JSON-LD, `llms.txt`, and the docs RSS feed.
Edit the introduction and workflow groups for `llms.txt` in `.smgen.yaml`.
The build also combines the current guides into `llms-full.txt` in registry
order. Each guide includes its public URL. Links point to published pages or
to repository files at the build revision. Code examples stay unchanged.

`sitemap.xml` and `llms.txt` list current pages only. The 404 and legacy guides
stay available with `noindex`. The sitemap dates guides by their last committed
source edit. `rss.xml` lists the 20 most recently changed guides, one item per
guide. Use a full checkout for complete dates. Shallow history can omit older
guides from RSS; a checkout boundary is not a publication date.

SMGen is pinned to the [0.3.1 release candidate](https://github.com/seanmorris/smgen/commit/9f0d0acd80bc84c962ab8a4d6bc261893c178b6f),
and the assistant to the [0.2.2 release candidate](https://github.com/seanmorris/smgen-assistant/commit/46f897018f4765c1cec70e1f1c3c52c73e667fb0).
These exact commits make the rollout reviewable before npm publication. Update
the package manifest and lockfile together when changing either dependency.
