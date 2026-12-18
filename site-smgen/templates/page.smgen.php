<?php
use Smgen\Template\PageContext;

$site = json_decode(file_get_contents(getenv('BRIDGE_CATALOG')), true, flags: JSON_THROW_ON_ERROR);
$escape = static fn($value) => htmlspecialchars($value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
$url = static fn($route) => $escape($site['base'] . ltrim($route, '/'));
return static function (PageContext $context) use ($site, $escape, $url) {
    $route = $context->frontmatter()['route'];
    $page = $site['pages'][$route];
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
        ?><a href="https://github.com/seanmorris/lean-bridge">GitHub <span aria-hidden="true">↗</span></a><?php
    };
    ob_start();
?>
<!doctype html>
<html lang="en" data-site-base="<?= $url('/') ?>">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="theme-color" content="#09111f">
<title><?= $escape($page['title']) ?> | Lean Bridge</title>
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Ctext x='6' y='26' font-size='30' fill='%23adf7b6'%3Eλ%3C/text%3E%3C/svg%3E">
<link rel="stylesheet" href="<?= $url('assets/site.css') ?>">
<?php if ($kind === 'demo'): ?>
<?php foreach ($page['styles'] as $style): ?>
<link rel="stylesheet" href="<?= $url($style) ?>">
<?php endforeach ?>
<script type="module" src="<?= $url($site['client']) ?>"></script>
<?php elseif ($kind === 'guide' || $kind === 'gallery'): ?>
<script type="module" src="<?= $url('assets/navigation.mjs') ?>"></script>
<?php endif ?>
</head>
<body>
<a class="skip-link" href="#main-content">Skip to content</a>
<header class="site-header"><div class="site-header-inner">
<a class="site-brand" href="<?= $url('/') ?>"><b aria-hidden="true">λ</b><span>Lean Bridge</span></a>
<nav class="site-links" aria-label="Main navigation"><?php $links() ?></nav>
<details class="mobile-navigation"><summary>Menu</summary><nav aria-label="Mobile navigation"><?php $links() ?></nav></details>
</div></header>
<?php if ($kind === 'guide'): ?>
<?php require __DIR__ . '/guide.php'; ?>
<?php elseif ($kind === 'demo'): ?>
<div data-workbench="<?= $escape($page['slug']) ?>"><!--workbench--></div>
<?php elseif ($kind === 'missing'): ?>
<main class="site-main not-found" id="main-content"><p class="eyebrow">404 / Page not found</p>
<h1>There is no page at this address.</h1>
<div class="hero-actions"><a class="action-link" href="<?= $url('/docs/') ?>">Open documentation →</a>
<a href="<?= $url('/demos/') ?>">Browse demos →</a></div></main>
<?php else: ?>
<?php require __DIR__ . '/gallery.php'; ?>
<?php endif ?>
<footer class="site-footer"><div><b>Lean Bridge</b><p>Checked Lean. Ordinary application code.</p></div>
<div class="footer-links"><a href="<?= $url('/docs/contributing/') ?>">Contributing</a>
<a href="<?= $url('/status/') ?>">Implementation status</a>
<a href="<?= $url('/build-identity.json') ?>">Build identity</a>
<span id="build-identity">Source <?= $escape($site['revision']) ?></span></div></footer>
</body>
</html>
<?php
    // Only the body placeholder is a Pandoc expression, even if a title contains a dollar sign.
    return str_replace('<!--body-->', '$body$', str_replace('$', '$$', ob_get_clean()));
};
