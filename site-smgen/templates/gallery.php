<?php
$card = static function (array $demo) use ($escape, $url) {
?>
<article class="demo-card" data-group="<?= $escape($demo['group']) ?>" data-search="<?= $escape($demo['title'] . ' ' . $demo['category'] . ' ' . $demo['summary']) ?>"><a href="<?= $url($demo['canonicalPage']) ?>">
<img class="card-thumb" src="<?= $url('assets/thumbnails/' . $demo['slug'] . '.jpg') ?>" alt="" width="640" height="360" loading="lazy" decoding="async">
<div class="card-body"><p class="card-scenario"><?= $escape($demo['scenario']) ?></p>
<h3><?= $escape($demo['algorithm']) ?></h3>
<p class="card-proof"><b>Lean proves</b> <?= $escape($demo['guarantee']) ?></p>
</div></a></article>
<?php
};
// One worked example, read from the backoff demo's sources by the build: a Lean function, the build command, the application's call.
$path = static function (string $class, string $id, string $heading) use ($site, $escape, $url) {
?>
<section class="demo-path <?= $class ?>" aria-labelledby="<?= $id ?>"><h2 id="<?= $id ?>"><?= $escape($heading) ?></h2>
<ol><li><b>A Lean function</b><code><?= $escape($site['path']['signature']) ?></code></li>
<li><b>One build</b><code><?= $escape($site['path']['command']) ?></code></li>
<li><b>A call from the application</b><code><?= $escape($site['path']['imported']) ?><br><?= $escape($site['path']['call']) ?></code></li></ol>
<p>All three come from the backoff demo and are read from its sources when this site is built. <a href="<?= $url($site['path']['page']) ?>#use-it">See the whole path on that page</a></p></section>
<?php
};
$targets = array_filter($site['pages'], static fn($page) => $page['kind'] === 'guide' && ($page['section'] ?? '') === 'Target languages');
$consumers = array_filter($site['pages'], static fn($page) => $page['kind'] === 'guide' && ($page['group'] ?? '') === 'Use a package' && ($page['section'] ?? '') === 'Languages');
// A link to a guide, titled from the registry. A route that no longer exists fails the build.
$guide = static function (string $route) use ($site, $escape, $url) {
    if (!isset($site['pages'][$route])) {
        throw new RuntimeException('The home page links to a missing guide: ' . $route);
    }
    return '<a href="' . $url($route) . '">' . $escape($site['pages'][$route]['title']) . '</a>';
};
?>
<main class="site-main <?= $kind === 'home' ? 'home-page' : 'gallery-page' ?>" id="main-content">
<?php if ($kind === 'home'): ?>
<header class="home-hero"><div class="home-hero-copy">
<h1>Turn a Lean library into packages for other languages</h1>
<p class="lede">Write a library in Lean 4 and prove what its functions do. Lean Bridge turns it into packages you can install with npm, pip, Cargo, and other package managers.</p>
<ul class="hero-targets" aria-label="Languages Lean Bridge builds packages for">
<?php foreach ($targets as $route => $target): ?>
<li><a href="<?= $url($route) ?>"><?= $escape($target['navTitle'] ?? $target['title']) ?></a></li>
<?php endforeach ?>
</ul>
<div class="hero-actions"><a class="action-link" href="<?= $url('/demos/') ?>">Explore the demos →</a><a class="text-link" href="<?= $url('/docs/') ?>">Read the documentation →</a></div>
</div>
<div class="hero-art">
<figure class="hero-model" aria-hidden="true" data-hero-model="<?= $url('assets/hero/lean-bridge.glb') ?>"></figure>
<details class="hero-quote">
<summary><q>How can the net amount of entropy of the universe be massively decreased?</q><span class="hero-quote-source">Isaac Asimov, <cite>“The Last Question”</cite></span></summary>
<p>There is now sufficient data for a meaningful answer.</p>
</details>
</div>
</header>
<section class="home-steps" aria-labelledby="business-title">
<h2 id="business-title" class="steps-heading">What Lean Bridge does</h2>
<ul class="value-steps">
<li><p class="step-name">The package</p><h3>It installs like any other library</h3>
<p>The package installs with its language’s usual tool, such as pip, npm, or Cargo. Lean Bridge generates the bindings, so calling Lean from Python, or running it as WebAssembly in a browser, takes no foreign function interface (FFI) code. Using the package requires neither Lean nor Nix.</p>
<a href="<?= $url('/docs/consume/') ?>">Use a published package →</a></li>
<li><p class="step-name">Lean</p><h3>A proof covers every input</h3>
<p>Tests check the inputs someone chose. A Lean proof holds for every input of the property it names. Lean checks the proofs each time it compiles the library, so a change that breaks one stops the build before any package is made.</p>
<a href="<?= $url('/docs/concepts/change-risk/') ?>">See a rejected change →</a></li>
<li><p class="step-name">Dependent types</p><h3>A record can require a proof</h3>
<p>A journal entry can have the right fields and still be off by a cent. A Lean record can require proof that the debits and credits balance. The package checks the amounts when your application supplies them.</p>
<a href="<?= $url('/docs/verified-data/') ?>">Try a journal entry →</a></li>
</ul>
</section>
<section class="home-evidence interval-example" aria-labelledby="interval-title">
<div>
<h2 id="interval-title">Dependent types reject invalid input</h2>
<p>An interval from 3 to 3 has width zero. An interval from 10 to 3 is invalid, yet subtracting natural numbers gives zero for it too. The <code>ordered</code> field lets the library tell the two apart, and the caller never supplies a proof.</p>
<a class="text-link" href="<?= $url('/docs/concepts/dependent-types/') ?>">How the package checks inputs →</a>
</div>
<figure><figcaption>Lean</figcaption><pre><code>structure Interval where
  lo : Nat
  hi : Nat
  <strong>ordered : lo ≤ hi</strong></code></pre></figure>
<figure><figcaption>JavaScript</figcaption><pre><code>width({ lo: 3n, hi: 10n })
<strong>// Returns 7n</strong>
width({ lo: 10n, hi: 3n })
<strong class="rejected">// Throws before width runs</strong></code></pre></figure>
</section>
<section class="home-evidence home-trust" aria-labelledby="trust-title">
<div>
<h2 id="trust-title">Releases are reproducible, <span class="nowrap">byte-for-byte</span></h2>
<p>By default every build runs a pinned Nix toolchain, in Docker or natively, which fixes the sources, compilers, and build flags. Before <code>lean-bridge publish</code> uploads a package, it builds the package twice from clean checkouts and compares every file byte-for-byte. It refuses packages built with locally installed tools. Lean Bridge’s own releases are checked the same way, and every build writes a receipt that lists each archive with its hash.</p>
<p class="concept-links"><a href="<?= $url('/docs/lean/setup/') ?>#select-the-build-backend">Choose Docker or Nix →</a><a href="<?= $url('/docs/publish/local-handoff/') ?>#reproduce-the-package">Reproduce a package →</a><a href="<?= $url('/docs/consume/receive-package/') ?>#verify-a-local-package-set">Verify a receipt →</a></p>
</div>
<figure><figcaption>Terminal</figcaption><pre><code>lean-bridge verify \
  --receipt \
  package-set-receipt.json

<strong># Checks each archive's SHA-256
# and byte count. A changed byte
# fails. Needs no Lean or Nix.</strong></code></pre></figure>
<figure><figcaption>File hashes for the <a href="<?= $url($site['record']['page']) ?>">backoff demo</a></figcaption><pre><code><?php foreach ($site['record']['rows'] as [$name, $hash]): ?><?= $escape(str_pad($name, 19)) ?><?= $escape(substr($hash, 0, 12)) ?>…
<?php endforeach ?>

<strong># SHA-256 of each file. The demo
# page checks them in your browser.</strong></code></pre></figure>
</section>
<section class="home-evidence home-proofs" aria-labelledby="proofs-title">
<div>
<h2 id="proofs-title">Proofs are stronger than tests</h2>
<p>A test checks the inputs you wrote down. A theorem covers every input, and Lean checks its proof each time it compiles the library. In the backoff demo, <code>bounded</code> states that the retry ceiling never exceeds the cap, for any base, cap, and attempt number. If a change drops the cap from <code>ceiling</code>, Lean rejects the proof and the build stops before any package is made.</p>
<p class="concept-links"><a href="<?= $url($site['record']['page']) ?>#proof-title">Read the backoff proofs →</a><a href="<?= $url('/docs/concepts/change-risk/') ?>#choose-a-useful-theorem">Choose a useful theorem →</a><a href="<?= $url('/docs/concepts/change-risk/') ?>#use-tests-alongside-the-proof">Keep tests alongside the proof →</a></p>
</div>
<figure><figcaption>A test</figcaption><pre><code>assert(
  ceiling_ms(2, 64, 3) &lt;= 64);
assert(
  ceiling_ms(2, 64, 9) &lt;= 64);

<strong>// Checks attempts 3 and 9.</strong></code></pre></figure>
<figure><figcaption>A theorem</figcaption><pre><code>def ceiling (base cap : Nat)
    (attempt : Nat) :=
  min cap (base * 2 ^ attempt)

theorem bounded (b c i : Nat) :
    ceiling b c i ≤ c :=
  Nat.min_le_left _ _

<strong>-- Every base, cap, and attempt.</strong></code></pre></figure>
</section>
<section class="home-evidence editor-example" aria-labelledby="editor-title">
<div>
<h2 id="editor-title">Lean documentation in your editor</h2>
<p>Lean Bridge includes parameter names and the Lean author’s notes in the package for your language. Your editor can show them as you write a function call.</p>
<p>Here, the editor highlights <code>weights</code>, the third argument to <code>prepare</code>. Each weight is the cost of reaching the corresponding node in <code>targets</code>.</p>
<p>Going straight from node 0 to node 2 costs 5. Going through node 1 costs <code>1 + 2 = 3</code>, so Dijkstra’s algorithm chooses that route.</p>
<p class="concept-links"><a href="<?= $url('/demos/lean-dijkstra/') ?>#use-it">See the Dijkstra example →</a><a href="<?= $url('/docs/consume/') ?>#choose-your-language">Find your language guide →</a></p>
</div>
<?php foreach (['dark' => 'dijkstra-tooltip.png', 'light' => 'dijkstra-tooltip-light.png'] as $theme => $file): ?>
<a class="editor-shot" data-lightbox data-shot="<?= $theme ?>" href="<?= $url('assets/' . $file) ?>" aria-haspopup="dialog">
<img src="<?= $url('assets/' . $file) ?>" alt="TypeScript highlights weights in prepare(offsets, targets, weights) from @lean-bridge/dijkstra. The note from ShortestPath.lean says to prepare the graph once and reuse it for multiple queries." width="1380" height="696" loading="lazy" decoding="async">
</a>
<?php endforeach ?>
</section>
<section class="home-evidence value-example" aria-labelledby="values-title">
<div>
<h2 id="values-title">Values are marshaled, not serialized</h2>
<p>JSON can’t represent a JavaScript function or a <code>bigint</code>. Lean Bridge generates code that converts arguments and results between your language and Lean. This conversion is called marshaling.</p>
<p>Here, <code>callNat</code> receives a 31-digit integer and a JavaScript function. Lean calls the function while <code>callNat</code> runs, and JavaScript gets the exact sum back. If the function throws, the caller receives that exception.</p>
<p>The same converters keep every digit of a <code>Nat</code>, embedded NUL characters in a string, and the bytes of a <code>ByteArray</code>. Each crossing copies the data, so a change you make afterward does not reach Lean. A function that Lean returns stays in Lean, and you call it until you dispose of it.</p>
<p class="concept-links"><a href="<?= $url('/docs/reference/types/') ?>#generated-host-types">How each type converts →</a><a href="<?= $url('/docs/consume/javascript-typescript/') ?>#values-and-cleanup">Pass and return functions →</a><a href="<?= $url('/docs/concepts/ownership/') ?>">Release what Lean returns →</a></p>
</div>
<figure><figcaption>Lean</figcaption><pre><code>def callNat (value : Nat)
    <strong>(callback : Nat → Nat)</strong> :
    Nat :=
  callback value</code></pre></figure>
<figure><figcaption>JavaScript</figcaption><pre><code>callNat(1n &lt;&lt; 100n,
  value =&gt; value + 1n)
<strong>// Returns (1n &lt;&lt; 100n) + 1n.
// Lean called the function.</strong>

JSON.stringify(1n &lt;&lt; 100n)
<strong class="rejected">// Throws a TypeError</strong>
JSON.stringify(
  value =&gt; value + 1n)
<strong class="rejected">// Returns undefined</strong></code></pre></figure>
</section>
<section class="audience-section" aria-labelledby="start-title"><div class="section-heading"><h2 id="start-title">Getting started</h2></div>
<div class="start-paths">
<article class="start-path"><h3>Publish a Lean library</h3>
<p>Create or adapt a Lean implementation for use in downstream languages, and check its proofs.</p>
<ol><li><?= $guide('/docs/lean/setup/') ?></li><li><?= $guide('/docs/lean/first-component/') ?>, or <?= $guide('/docs/lean/existing-package/') ?></li><li><?= $guide('/docs/publish/') ?></li></ol>
<a class="text-link" href="<?= $url('/docs/lean/') ?>">All guides for building and publishing →</a></article>
<article class="start-path"><h3>Consume a Lean library</h3>
<p>Install a published package with your language’s tools, import its API, and call it from your code.</p>
<ol><li><?= $guide('/docs/consume/receive-package/') ?></li><li>Follow the guide for your language:
<ul class="hero-targets" aria-label="Guides for using a package, by language">
<?php foreach ($consumers as $route => $consumer): ?>
<li><a href="<?= $url($route) ?>"><?= $escape($consumer['navTitle'] ?? $consumer['title']) ?></a></li>
<?php endforeach ?>
</ul></li></ol>
<a class="text-link" href="<?= $url('/docs/consume/') ?>">All guides for using a package →</a></article>
</div>
<p class="concept-links"><a href="<?= $url('/docs/concepts/') ?>">Explore the concepts →</a><a href="<?= $url('/docs/concepts/auditable-claims/') ?>">Audit a claim →</a><a href="<?= $url('/docs/concepts/benchmarks/') ?>">Performance by language and runtime →</a><a href="<?= $url('/docs/concepts/adoption/') ?>">Plan an adoption →</a></p>
</section>
<section class="home-demos" aria-labelledby="gallery-title"><div class="section-heading"><h2 id="gallery-title">Demos</h2>
<p>Each demo is a small application that calls a Lean module with proofs. Its page states what the application does, what Lean does, and what Lean proved. <?= count($site['featured']) ?> of the <?= count($site['demos']) ?> are shown here.</p></div>
<div class="demo-grid" id="demo-grid">
<?php foreach ($site['featured'] as $slug) { foreach ($site['demos'] as $demo) { if ($demo['slug'] === $slug) { $card($demo); } } } ?>
</div>
<p class="all-demos"><a class="action-link" href="<?= $url('/demos/') ?>">All <?= count($site['demos']) ?> demos →</a></p>
</section>
<?php else: ?>
<?= $breadcrumbs ?>
<header class="page-intro"><h1>Demos</h1>
<p class="lede">Each of these <?= count($site['demos']) ?> applications calls an npm package generated by Lean Bridge. Try an example, inspect the proof, and see how to build the package and call it from JavaScript.</p></header>
<?php $path('gallery-path', 'path-title', 'Calling Lean from an application'); ?>
<nav class="demo-guides" aria-label="Demo guides">
<?php foreach ($site['pages'] as $link => $entry): ?>
<?php if ($entry['demoGuide'] ?? false): ?><?= $guide($link) ?><?php endif ?>
<?php endforeach ?>
</nav>
<div class="gallery-tools" hidden><label class="gallery-search">Find a demo<input type="search" placeholder="Algorithm or use case"></label>
<div class="gallery-filters" role="group" aria-label="Show"><button type="button" aria-pressed="true" data-filter="">All <span><?= count($site['demos']) ?></span></button>
<?php foreach ($site['groups'] as $group): ?>
<button type="button" aria-pressed="false" data-filter="<?= $escape($group) ?>"><?= $escape($group) ?> <span><?= count(array_filter($site['demos'], static fn($demo) => $demo['group'] === $group)) ?></span></button>
<?php endforeach ?>
</div></div>
<p class="gallery-example" data-search="yaml parsing configuration file"><a class="text-link" href="<?= $url('/docs/concepts/adoption/') ?>#try-l4yaml">Try the L4YAML parser →</a> Compare YAML inputs and outputs in the adoption guide.</p>
<p class="empty-gallery" role="status" hidden>No demos match. Try an algorithm name or a use case.</p>
<div class="demo-groups" id="demo-grid">
<?php foreach ($site['groups'] as $index => $group): ?>
<section class="demo-group" aria-labelledby="demo-group-<?= $index ?>"><h2 id="demo-group-<?= $index ?>"><?= $escape($group) ?></h2>
<div class="demo-grid">
<?php foreach ($site['demos'] as $demo) { if ($demo['group'] === $group) { $card($demo); } } ?>
</div></section>
<?php endforeach ?>
</div>
<noscript><p>The complete collection is listed above. Enable JavaScript to run an interactive demo.</p></noscript>
<?php endif ?>
</main>
