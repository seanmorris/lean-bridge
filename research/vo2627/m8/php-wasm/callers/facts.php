<?php

/**
 * What this PHP is, and a few things it does that a caller of the package
 * has to know. The harness runs it with the copies extension named in
 * php.ini and the views extension registered for dl().
 */

declare(strict_types=1);

$facts = [
    'php' => PHP_VERSION, 'intSize' => PHP_INT_SIZE, 'intMax' => PHP_INT_MAX, 'threadSafe' => (bool) PHP_ZTS, 'sapi' => PHP_SAPI,
    'ffi' => \extension_loaded('ffi'), 'gmp' => \extension_loaded('gmp'), 'bcmath' => \extension_loaded('bcmath'),
    'mbstring' => \extension_loaded('mbstring'), 'fibers' => \class_exists('Fiber'),
    'dl' => \function_exists('dl'), 'enableDl' => \ini_get('enable_dl'), 'stderrConstant' => \defined('STDERR'),
];
// The second argument tells which pass this is: before or after a refresh.
if ($argv[2] === 'before') {
    // Two blocks that this script never frees, and one extension loaded by dl().
    \vo_copies_alloc(8);
    \vo_copies_alloc(8);
    $facts['blocks'] = \vo_copies_blocks();
    $facts['viewsLoaded'] = \dl('php8.4-vo_views.so');
    $facts['viewsBlocks'] = \vo_views_blocks() + (\vo_views_alloc(8) === 0 ? 0 : 1);
    // An array nested 2,000 levels deep is built and freed.
    $deep = [7];
    for ($step = 0; $step < 1000; ++$step) {
        $deep = ['xs' => [$deep]];
    }
    unset($deep);
    $facts['freed2000Levels'] = true;
    // A memory limit: 32 MiB allocated under a limit of 8M.
    \ini_set('memory_limit', '8M');
    $facts['memoryLimitNow'] = \ini_get('memory_limit');
    $large = \str_repeat('x', 32 * 1024 * 1024);
    $facts['allocatedPastLimit'] = \strlen($large);
    unset($large);
    \ini_set('memory_limit', '512M');
} else {
    // The startup extension and the package's memory outlive the refresh.
    $facts['copiesPresent'] = \function_exists('vo_copies_call');
    $facts['blocks'] = \vo_copies_blocks();
    // The extension that dl() loaded is gone from PHP. Its memory is not.
    $facts['viewsPresent'] = \function_exists('vo_views_call');
    $facts['viewsLoadedAgain'] = \dl('php8.4-vo_views.so');
    $facts['viewsBlocks'] = \vo_views_blocks();
}
echo \json_encode($facts), "\n";
