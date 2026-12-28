<?php
use Smgen\Template\PageContext;

$site = json_decode(file_get_contents(getenv('BRIDGE_CATALOG')), true, flags: JSON_THROW_ON_ERROR);
$escape = static fn($value) => htmlspecialchars($value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
$url = static fn($route) => $escape($site['base'] . ltrim($route, '/'));
return static function (PageContext $context) use ($site, $escape, $url) {
    $meta = $context->frontmatter();
    $route = $meta['route'];
    // Keep the preview's navigation local even though discovery URLs are absolute.
    $breadcrumbs = '';
    if (!empty($meta['breadcrumbs'])) {
        $breadcrumbs = str_replace('href="' . $context->assetUrl('/'), 'href="' . $url('/'), $context->renderBreadcrumbs());
    }
    $page = $site['pages'][$route];
    $searchTitle = $page['searchTitle'] ?? $page['title'];
    $kind = $page['kind'];
    $active = match ($kind) {
        'guide' => '/docs/',
        'demo', 'gallery' => '/demos/',
        default => $route,
    };
    $links = static function () use ($url, $active) {
        foreach (['/' => 'Home', '/demos/' => 'Demos', '/docs/' => 'Docs'] as $path => $label) {
            ?><a href="<?= $url($path) ?>"<?= $active === $path ? ' aria-current="page"' : '' ?>><?= $label ?></a><?php
        }
        ?><a href="https://github.com/seanmorris/lean-bridge" target="_blank" rel="noopener noreferrer">GitHub <span aria-hidden="true">↗</span></a><?php
    };
    ob_start();
?>
<!doctype html>
<html lang="en" class="dark" data-site-base="<?= $url('/') ?>">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="theme-color" content="#09111f">
<script><?= $site['themeScript'] ?></script>
<script><?= $site['analyticsScript'] ?></script>
<title><?= $escape($searchTitle) ?> | Lean Bridge</title>
<?php if ($context->llmsEnabled()): ?>
<link rel="describedby" type="text/markdown" href="<?= $url('llms.txt') ?>">
<?php endif ?>
<?php foreach ($context->rssFeeds() as $feed): ?>
<link rel="alternate" type="application/rss+xml" title="<?= $escape($feed['title']) ?>" href="<?= $url($feed['path']) ?>">
<?php endforeach ?>
<link rel="sitemap" type="application/xml" href="<?= $url('sitemap.xml') ?>">
<?php if ($meta['indexable']): ?>
<link rel="canonical" href="<?= $escape($meta['jsonld']['url']) ?>">
<meta name="description" content="<?= $escape($meta['description-meta']) ?>">
<meta property="og:site_name" content="Lean Bridge">
<meta property="og:type" content="<?= $kind === 'guide' ? 'article' : 'website' ?>">
<meta property="og:title" content="<?= $escape($searchTitle) ?> | Lean Bridge">
<meta property="og:description" content="<?= $escape($meta['description-meta']) ?>">
<meta property="og:url" content="<?= $escape($meta['jsonld']['url']) ?>">
<meta property="og:image" content="<?= $escape($meta['jsonld']['image']) ?>">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="<?= $escape('Lean Bridge: ' . $searchTitle) ?>">
<meta name="twitter:card" content="summary_large_image">
<?= $context->renderJsonLd() ?>
<?php else: ?>
<meta name="robots" content="noindex,follow">
<?php endif ?>
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Ctext x='6' y='26' font-size='30' fill='%23adf7b6'%3Eλ%3C/text%3E%3C/svg%3E">
<link rel="stylesheet" href="<?= $url('assets/site.css') ?>">
<script type="module" src="<?= $url('assets/links.mjs') ?>"></script>
<script type="module" src="<?= $url('assets/navigation.mjs') ?>"></script>
<?php if ($kind === 'demo'): ?>
<?php foreach ($page['styles'] as $style): ?>
<link rel="stylesheet" href="<?= $url($style) ?>">
<?php endforeach ?>
<?php foreach ($page['imports'] as $module): ?>
<link rel="modulepreload" href="<?= $url($module) ?>">
<?php endforeach ?>
<?php if (!empty($page['wasm'])): ?>
<template id="workbench-wasm">
<?php foreach ($page['wasm'] as $binary): ?>
<link rel="preload" as="fetch" type="application/wasm" fetchpriority="low" crossorigin href="<?= $url($binary) ?>">
<?php endforeach ?>
</template>
<?php endif ?>
<script type="module" src="<?= $url($page['client']) ?>"></script>
<?php elseif ($kind === 'gallery'): ?>
<script type="module" src="<?= $url('assets/gallery-filter.mjs') ?>"></script>
<?php elseif ($route === '/docs/concepts/adoption/'): ?>
<link rel="stylesheet" href="<?= $url('assets/l4yaml/lab.css') ?>">
<script type="module" src="<?= $url('assets/constraints/mount.mjs') ?>"></script>
<?php elseif ($route === '/docs/verified-data/'): ?>
<link rel="stylesheet" href="<?= $url('assets/constraints/playground.css') ?>">
<script type="module" src="<?= $url('assets/constraints/mount.mjs') ?>"></script>
<?php elseif ($kind === 'home'): ?>
<script type="module" src="<?= $url('assets/hero.mjs') ?>"></script>
<?php endif ?>
</head>
<body>
<a class="skip-link" href="#main-content">Skip to content</a>
<header class="site-header"><div class="site-header-inner">
<a class="site-brand" href="<?= $url('/') ?>"><b aria-hidden="true">λ</b><span>Lean Bridge</span></a>
<div class="doc-search" role="search" aria-label="Documentation" hidden>
<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg>
<input id="doc-search" type="search" aria-label="Search documentation" placeholder="Search docs" aria-controls="doc-results" autocomplete="off">
<div id="doc-results" class="search-results" aria-live="polite"></div>
</div>
<nav class="site-links" aria-label="Main navigation"><?php $links() ?></nav>
<button class="theme-toggle" type="button" data-theme-toggle aria-label="Switch to light theme" title="Switch to light theme"><svg class="to-light" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg><svg class="to-dark" viewBox="0 0 24 24" aria-hidden="true"><path d="M20.5 14.2A8.5 8.5 0 0 1 9.8 3.5a8.5 8.5 0 1 0 10.7 10.7z"/></svg></button>
<details class="mobile-navigation"><summary>Menu</summary><nav aria-label="Mobile navigation"><?php $links() ?></nav></details>
</div></header>
<?php if ($kind === 'guide'): ?>
<?php require __DIR__ . '/guide.php'; ?>
<?php elseif ($kind === 'demo'): ?>
<?= $breadcrumbs ?>
<div data-workbench="<?= $escape($page['slug']) ?>"><!--workbench--></div>
<article class="site-main algorithm-notes" aria-labelledby="algorithm-notes-title">
<h2 id="algorithm-notes-title"><?= $escape($page['algorithm']) ?> explained</h2>
<div>
<section><h3>Method</h3><p><?= $escape($page['note']['method']) ?></p></section>
<section><h3>Time and space</h3><p><?= $escape($page['note']['cost']) ?></p></section>
<section><h3>Common mistake</h3><p><?= $escape($page['note']['pitfall']) ?></p></section>
</div>
<p><a href="#proof-title">Proved in Lean</a> · Compare with <a href="<?= $url($page['related']['canonicalPage']) ?>"><?= $escape($page['related']['algorithm']) ?></a></p>
</article>
<?php elseif ($kind === 'missing'): ?>
<main class="site-main not-found" id="main-content"><p class="eyebrow">404 / Page not found</p>
<h1>There is no page at this address.</h1>
<div class="hero-actions"><a class="action-link" href="<?= $url('/docs/') ?>">Open documentation →</a>
<a href="<?= $url('/demos/') ?>">Browse demos →</a></div></main>
<?php else: ?>
<?php require __DIR__ . '/gallery.php'; ?>
<?php endif ?>
<dialog class="image-viewer" aria-label="Full-size image">
<form method="dialog"><button type="button" aria-label="Actual size" aria-pressed="false">1:1</button><button type="submit" aria-label="Close image" autofocus>×</button></form>
<div></div>
</dialog>
<footer class="site-footer"><div><b>Lean Bridge</b><p>Turns a Lean library into packages for other languages.</p></div>
<div class="footer-links"><a href="<?= $url('/docs/contributing/') ?>">Contributing</a>
<a href="<?= $url('/roadmap/') ?>">Roadmap</a>
<a href="<?= $url('/status/') ?>">Implementation status</a>
<a href="<?= $url('/rss.xml') ?>" target="_blank" rel="noopener noreferrer">Docs RSS</a>
<a href="<?= $url('/llms.txt') ?>" target="_blank" rel="noopener noreferrer">llms.txt</a>
<a href="<?= $url('/llms-full.txt') ?>" target="_blank" rel="noopener noreferrer">llms-full.txt</a>
<a href="<?= $url('/build-identity.json') ?>" target="_blank" rel="noopener noreferrer">Build identity</a>
<span id="build-identity">Source <?= $escape($site['revision']) ?></span></div></footer>
<script defer src="<?= $url('__smgen-assistant/loader.js') ?>"></script>
</body>
</html>
<?php
    // Only the body placeholder is a Pandoc expression, even if a title contains a dollar sign.
    return str_replace('<!--body-->', '$body$', str_replace('$', '$$', ob_get_clean()));
};
