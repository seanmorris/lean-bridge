<div class="docs-layout">
<aside class="docs-sidebar" aria-label="Documentation navigation">
<div class="doc-search" hidden>
<label for="doc-search">Search documentation</label>
<input id="doc-search" type="search" placeholder="Exports, packages, runtimes…">
<div class="search-results" aria-live="polite"></div>
</div>
<details class="doc-navigation" open><summary>Browse guides</summary><nav aria-label="Guides">
<?php foreach ($site['navigation'] as $group => $sections): ?>
<section><h2><?= $escape($group) ?></h2>
<?php foreach ($sections as $section => $entries): ?>
<div>
<?php if ($section): ?><h3><?= $escape($section) ?></h3><?php endif ?>
<?php foreach ($entries as $link => $name): ?>
<a href="<?= $url($link) ?>"<?= $route === $link ? ' aria-current="page"' : '' ?>><?= $escape($name) ?></a>
<?php endforeach ?>
</div>
<?php endforeach ?>
</section>
<?php endforeach ?>
</nav></details>
</aside>
<main class="doc-content" id="main-content">
<p class="eyebrow">Documentation / <?= $escape($page['group']) ?></p>
<article><!--body--></article>
<?php if ($page['neighbors']): ?>
<nav class="doc-pagination" aria-label="Continue reading">
<?php foreach ($page['neighbors'] as $rel => $neighbor): ?>
<a rel="<?= $rel ?>" href="<?= $url($neighbor) ?>"><span><?= $rel === 'prev' ? '← Previous' : 'Next' ?> in <?= $escape($page['group']) ?></span><?= $escape($site['pages'][$neighbor]['title']) ?></a>
<?php endforeach ?>
</nav>
<?php endif ?>
<footer class="doc-source"><a href="<?= $escape($page['sourceUrl']) ?>">View canonical Markdown ↗</a>
<span>Built from <?= substr($page['sourceSha256'], 0, 12) ?></span></footer>
</main>
<aside class="doc-outline"><nav aria-label="On this page"><h2>On this page</h2><!--outline--></nav></aside>
</div>
