<main class="site-main <?= $kind === 'home' ? 'home-page' : 'gallery-page' ?>" id="main-content">
<?php if ($kind === 'home'): ?>
<header class="home-hero"><p class="eyebrow">Lean 4 → WebAssembly</p>
<h1>Prove it in Lean.<br><em>Use it in your application.</em></h1>
<p class="lede">Compile checked Lean code for other languages. Explore the working demos, inspect their proofs, and follow the path from a Lean library to a downstream package.</p>
<div class="hero-actions"><a class="action-link" href="<?= $url('/demos/') ?>">Explore the demos →</a><a class="text-link" href="<?= $url('/docs/') ?>">Read the documentation →</a></div>
</header>
<section class="audience-section" aria-labelledby="start-title"><div class="section-heading"><p class="eyebrow">Choose your workflow</p><h2 id="start-title">Build a package or use one.</h2></div>
	<div class="three-up workflow-cards"><a href="<?= $url('/docs/lean/') ?>"><span class="card-number">01 / Build and publish</span><h3>Share your Lean library</h3><p>Create a library or adapt an existing one, check its proofs, and publish packages for other languages.</p><span class="text-link">Build and publish a package →</span></a>
		<a href="<?= $url('/docs/consume/') ?>"><span class="card-number">02 / Use a package</span><h3>Use it in your application</h3><p>Install a published package with your language’s tools, import its API, and call it from your application.</p><span class="text-link">Use a published package →</span></a></div>
</section>
<section class="business-explainer" aria-labelledby="business-title"><div class="section-heading"><p class="eyebrow">What the proofs change</p><h2 id="business-title">Lean checks the core before the browser runs it.</h2></div>
	<div class="explainer-points three-up">
<article><h3>Lean rejects changes that break a proof</h3><p>When a code change invalidates a proof, Lean reports an error. The build stops before producing the demo artifact.</p><a href="<?= $url('/docs/concepts/change-risk/') ?>">See a rejected change →</a></article>
<article><h3>Reviewers can trace each claim</h3><p>Each demo names its guarantees and exposes the Lean source, theorem names, source hashes, and build receipt.</p><a href="<?= $url('/docs/concepts/auditable-claims/') ?>">Audit a claim →</a></article>
<article><h3>The browser uses generic cores</h3><p>The Lean APIs accept graphs, sequences, requests, or boxes. JavaScript turns each interactive example into inputs for its reusable core.</p><a href="<?= $url('/docs/concepts/reusable-cores/') ?>">Reuse a core →</a></article>
</div>
	<p class="explainer-summary">Tests check selected inputs and outputs. These demos add Lean proofs for named properties of each core algorithm. The build checks those proofs before compiling the same Lean implementation to WebAssembly.</p>
	<p class="concept-links"><a href="<?= $url('/docs/concepts/') ?>">Explore the concepts →</a><a href="<?= $url('/docs/concepts/benchmarks/') ?>">Read the benchmarks →</a><a href="<?= $url('/docs/concepts/adoption/') ?>">Plan an adoption →</a></p>
</section>
<section aria-labelledby="gallery-title"><div class="section-heading"><p class="eyebrow">Run and inspect</p><h2 id="gallery-title">Verified demos</h2><p>Change the inputs. Watch the result. Read the proof behind it.</p></div>
<?php else: ?>
<?= $breadcrumbs ?>
<header class="page-intro"><p class="eyebrow">Lean 4 → WebAssembly</p><h1>Algorithms you can run and inspect.</h1><p class="lede"><?= count($site['demos']) ?> interactive implementations, each with checked Lean proofs and a browser benchmark.</p></header>
<label class="gallery-search" hidden>Find a demo<input type="search" placeholder="Algorithm, category, or use case"></label>
<p class="empty-gallery" role="status" hidden>No demos match. Try an algorithm name or category.</p>
<?php endif ?>
<div class="demo-grid" id="demo-grid">
<?php foreach ($site['demos'] as $index => $demo): ?>
<article class="demo-card accent-<?= $escape($demo['accent']) ?>"><a href="<?= $url($demo['canonicalPage']) ?>">
<div class="card-meta"><span><?= $escape($demo['category']) ?></span><span><?= sprintf('%02d', $index + 1) ?></span></div>
<h3><?= $escape($demo['title']) ?></h3><p><?= $escape($demo['summary']) ?></p>
<div class="theorem-list"><?php foreach (array_slice($demo['theorems'], 0, 2) as $theorem): ?><code><?= $escape($theorem) ?></code><?php endforeach ?></div>
<span class="card-action">Open demo <span aria-hidden="true">↗</span></span></a></article>
<?php endforeach ?>
</div>
<?php if ($kind === 'home'): ?></section>
<?php else: ?>
<noscript><p>The complete collection is listed above. Enable JavaScript to run an interactive demo.</p></noscript>
<?php endif ?>
</main>
