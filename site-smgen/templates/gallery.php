<?php
$packaged = count(array_filter($site['demos'], static fn($demo) => ($demo['runtimeKind'] ?? '') === 'package'));
$card = static function (array $demo) use ($escape, $url) {
    $package = ($demo['runtimeKind'] ?? '') === 'package';
?>
<article class="demo-card" data-group="<?= $escape($demo['group']) ?>"<?= $package ? ' data-package' : '' ?> data-search="<?= $escape($demo['title'] . ' ' . $demo['category'] . ' ' . $demo['summary']) ?>"><a href="<?= $url($demo['canonicalPage']) ?>">
<img class="card-thumb" src="<?= $url('assets/thumbnails/' . $demo['slug'] . '.jpg') ?>" alt="" width="640" height="360" loading="lazy" decoding="async">
<div class="card-body"><p class="card-scenario"><?= $escape($demo['scenario']) ?></p>
<h3><?= $escape($demo['algorithm']) ?></h3>
<p class="card-proof"><b>Lean proves</b> <?= $escape($demo['guarantee']) ?></p>
<?php if ($package): ?><p class="card-kind">Runs the npm package Lean Bridge generated</p><?php endif ?>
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
<p class="lede">Write and prove a library in Lean. Lean Bridge builds it into a package for each language you choose. Each package installs with that language’s usual tools and is called like any other library.</p>
<ul class="hero-targets" aria-label="Languages Lean Bridge builds packages for">
<?php foreach ($targets as $route => $target): ?>
<li><a href="<?= $url($route) ?>"><?= $escape($target['navTitle'] ?? $target['title']) ?></a></li>
<?php endforeach ?>
</ul>
<div class="hero-actions"><a class="action-link" href="<?= $url('/demos/') ?>">Explore the demos →</a><a class="text-link" href="<?= $url('/docs/') ?>">Read the documentation →</a></div>
</div>
<figure class="hero-model" aria-hidden="true" data-hero-model="<?= $url('assets/hero/lean-bridge.glb') ?>" data-dark="<?= $url('assets/hero/lean-bridge-dark.webp') ?>" data-light="<?= $url('assets/hero/lean-bridge-light.webp') ?>"><noscript><img src="<?= $url('assets/hero/lean-bridge-dark.webp') ?>" alt="" width="1120" height="748"></noscript></figure>
</header>
<section class="home-steps" aria-label="From Lean source to an installed package">
<ol class="value-steps">
<li><p class="step-name">Lean</p><h3>A proof covers every input</h3>
<p>Tests check the inputs someone chose. A Lean proof holds for every input of the property it names. Lean checks the proofs each time it compiles the library, so a change that breaks one stops the build before any package is made.</p>
<a href="<?= $url('/docs/concepts/change-risk/') ?>">See a rejected change →</a></li>
<li><p class="step-name">Nix</p><h3>The build can be repeated and checked</h3>
<p>Nix locks the sources, compilers, and build flags, so a build that runs on it produces the same archives every time, byte for byte, whatever the build machine has installed. The release process builds twice from clean sources and compares the results before anything is published. For every language, the build writes a receipt that lists each archive with its hash.</p>
<a href="<?= $url('/docs/concepts/auditable-claims/') ?>">Audit a claim →</a></li>
<li><p class="step-name">The package</p><h3>It installs like any other library</h3>
<p>Lean Bridge generates the binding code and an API in each target language, so none of it is written by hand. The package installs with that language’s usual tools, and code that depends on it calls the Lean functions directly. Using it needs neither Lean nor Nix.</p>
<a href="<?= $url('/docs/consume/') ?>">Use a published package →</a></li>
</ol>
<p class="concept-links"><a href="<?= $url('/docs/concepts/') ?>">Explore the concepts →</a><a href="<?= $url('/docs/concepts/benchmarks/') ?>">Read the benchmarks →</a><a href="<?= $url('/docs/concepts/adoption/') ?>">Plan an adoption →</a></p>
</section>
<section class="audience-section" aria-labelledby="start-title"><div class="section-heading"><h2 id="start-title">Getting started</h2></div>
<div class="start-paths">
<article class="start-path"><h3>Publish a Lean library</h3>
<p>Create a library or adapt an existing one, check its proofs, and publish packages for other languages.</p>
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
<p class="lede"><?= count($site['demos']) ?> small applications, each calling a Lean module with proofs. Each page states what the application does and what Lean does, and shows the proof that Lean checked before the build. <?= $packaged ?> of them call their module through an npm package that Lean Bridge generated. Those pages also show the Lean source, the build command, and the calling code.</p></header>
<?php $path('gallery-path', 'path-title', 'Calling Lean from an application'); ?>
<div class="gallery-tools" hidden><label class="gallery-search">Find a demo<input type="search" placeholder="Algorithm or use case"></label>
<div class="gallery-filters" role="group" aria-label="Show"><button type="button" aria-pressed="true" data-filter="">All <span><?= count($site['demos']) ?></span></button>
<?php foreach ($site['groups'] as $group): ?>
<button type="button" aria-pressed="false" data-filter="<?= $escape($group) ?>"><?= $escape($group) ?> <span><?= count(array_filter($site['demos'], static fn($demo) => $demo['group'] === $group)) ?></span></button>
<?php endforeach ?>
<button type="button" aria-pressed="false" data-filter="package">Generated packages <span><?= $packaged ?></span></button></div></div>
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
