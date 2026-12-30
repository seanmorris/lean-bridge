<?php

/**
 * Ask the package what it holds after faults.php ended, by the two
 * addresses faults.php printed. The harness runs this in the same PHP-Wasm
 * instance, once as the next run and once more after a refresh.
 */

declare(strict_types=1);

[$holder, $witness] = [(int) $argv[2], (int) $argv[3]];
$line = ['viewsPresent' => \function_exists('vo_views_call')];
if (!$line['viewsPresent']) {
    // A refresh removes an extension that dl() loaded. Its memory stays.
    $line['loadedAgain'] = \dl('php8.4-vo_views.so');
}
// What the client's destructor wrote, if PHP has destroyed the Views object.
[, $ran, $owners, $status] = \unpack('V3', \vo_views_read($witness, 12));
$line['destructorRan'] = $ran === 1;
if ($ran === 1) {
    $line['destructor'] = ['owners' => $owners, 'destroy' => $status];
}
if ($ran === 0 || $status !== 0) {
    // The holder is still allocated: the object lives, or the package kept the context.
    $runtime = \unpack('V', \vo_views_read($holder, 4))[1];
    $line['contextKept'] = $runtime !== 0;
    if ($runtime !== 0) {
        $line['owners'] = \vo_views_call('vo_owners', $runtime);
        $line['slots'] = \vo_views_call('vo_live', $runtime);
        // Status 0 destroys the context with all it holds. Status 7 means a visit never ended.
        $line['destroy'] = \vo_views_call('vo_destroy', $holder);
    }
}

// Whatever happened, the package must still serve a new context.
require_once __DIR__ . '/Vo.php';
$package = new Vo\Package($argv[1]);
$views = new Vo\Views($package);
$tree = ['kind' => 'leaf', 'n' => '18446744073709551616'];
$view = $views->root(Vo\Views::TREE, $tree);
$ran = false;
$views->visit($view, static function () use (&$ran): void {
    $ran = true;
});
$line['worksAfter'] = $ran && $views->snapshot($view, 'tree') === $tree;
$view->close();
$line['newContextDestroy'] = $views->destroy();
echo \json_encode($line), "\n";
