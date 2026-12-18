<?php
// SMGen calls this project override with BASE_URL, output directory and manifest.
// Only advertise current routes. Staged Markdown mtimes reflect the build, not edits.
require_once __DIR__ . '/../node_modules/smgen/helpers/sitemap.php';

$xml = new XMLWriter();
$xml->openUri('php://stdout');
$xml->setIndent(true);
$xml->startDocument('1.0', 'UTF-8');
$xml->startElementNS(null, 'urlset', 'http://www.sitemaps.org/schemas/sitemap/0.9');
$manifest = file($argv[3], FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
if ($manifest === false) throw new RuntimeException('Missing SMGen manifest');
sort($manifest, SORT_STRING);
foreach ($manifest as $line) {
    [$output, $source] = explode("\t", $line, 2);
    $meta = parsePageFrontmatter($source);
    if (empty($meta['indexable'])) continue;
    $xml->startElement('url');
    $xml->writeElement('loc', rtrim($argv[1], '/') . encodeUrlPath(smgenPublicOutputPath($output)));
    if (isset($meta['modified'])) {
        $value = new DateTimeImmutable($meta['modified']);
        $xml->writeElement('lastmod', gmdate('Y-m-d', $value->getTimestamp()));
    }
    $xml->endElement();
}
$xml->endDocument();
$xml->flush();
