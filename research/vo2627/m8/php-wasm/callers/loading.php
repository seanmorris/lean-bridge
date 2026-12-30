<?php

/**
 * Both halves of the package in one PHP, in a given order and with each
 * extension either named in php.ini or loaded by dl() on first use.
 *
 * Arguments after the package root: the order in which the two halves are
 * first used, as "copies,views" or "views,copies". Then how each must have
 * arrived, as JSON such as {"copies":"startup","views":"dl"}. Then the two
 * identities of the 64-bit package, which this build must refuse.
 */

declare(strict_types=1);

require __DIR__ . '/Vo.php';
require __DIR__ . '/Check.php';

use Vo\Check;
use Vo\Copies;
use Vo\Package;
use Vo\Refused;
use Vo\Views;

$order = \explode(',', $argv[2]);
$expected = \json_decode($argv[3], true);
[$probe64, $views64] = [$argv[4], $argv[5]];
$package = new Package($argv[1]);
$tree = ['kind' => 'children', 'xs' => [['kind' => 'leaf', 'n' => 3], ['kind' => 'leaf', 'n' => '1180591620717411303424']]];

// Before first use, only what php.ini named is there.
foreach ($expected as $role => $how) {
    Check::same(\function_exists("vo_{$role}_call"), $how === 'startup', "$role is " . ($how === 'startup' ? 'present' : 'absent') . ' before its first use');
}
$halves = [];
foreach ($order as $index => $role) {
    $halves[$role] = $role === 'copies' ? new Copies($package) : new Views($package);
    Check::same($package->loaded[$role], $expected[$role], "$role arrived by {$expected[$role]}");
    if ($index === 0) {
        // The first half works alone, and loading it did not load the other.
        $other = $order[1];
        Check::same(\function_exists("vo_{$other}_call"), $expected[$other] === 'startup', "using $role alone did not load $other");
        if ($role === 'copies') {
            Check::same($halves[$role]->call('tree', $tree), $tree, 'copies work before Views are loaded');
        } else {
            $view = $halves[$role]->root(Views::TREE, $tree);
            Check::same($halves[$role]->snapshot($view, 'tree'), $tree, 'Views work before copies are loaded');
            $view->close();
        }
    }
}
/** @var Copies $copies */
$copies = $halves['copies'];
/** @var Views $views */
$views = $halves['views'];
$works = static function () use ($copies, $views, $tree): bool {
    $view = $views->root(Views::TREE, $tree);
    try {
        return $copies->call('tree', $tree) === $tree && $views->snapshot($view, 'tree') === $tree;
    } finally {
        $view->close();
    }
};
Check::that($works(), 'both halves work together');

// One graph module and one Lean runtime serve both extensions.
$identity = \vo_copies_call('copy_runtime_identity');
Check::that($identity !== 0 && $identity === \vo_views_call('view_runtime_identity'), 'both extensions report one runtime');
// One memory: a block from one extension is the same bytes through the other.
$block = \vo_copies_alloc(8);
\vo_views_write($block, 'one heap');
Check::same(\vo_copies_read($block, 8), 'one heap', 'a block written through one extension reads the same through the other');
\vo_copies_free($block);

// Loading an extension a second time is refused by PHP and harms nothing.
// PHP prints "Module ... is already loaded" as a core warning, which no
// error handler receives.
$warning = null;
\set_error_handler(static function (int $severity, string $message) use (&$warning): bool {
    $warning = $message;
    return true;
});
$again = \dl('php8.4-vo_' . $order[0] . '.so');
\restore_error_handler();
Check::that($again === false && $warning === null, 'a second dl() of a loaded extension returns false');
Check::that($works(), 'and both halves still work');

// The copy operations have one switch for the whole instance. An open the
// package refuses closes them for every caller. Views are another agreement.
$open = static function (string $function, string $prefix, int $abi, string $identity, int ...$more) use ($package): int {
    try {
        return ($prefix . 'call')($function, $abi, $package->text($identity), ...$more);
    } finally {
        $package->release();
    }
};
foreach (['the 64-bit package' => $probe64, 'no package' => \str_repeat('0', 64)] as $whose => $wrong) {
    Check::same($open('probe_open', 'vo_copies_', 1, $wrong), 5, "an open with the identity of $whose is refused");
    Check::refused('a copy after the refused open', static fn() => $copies->call('tree', $tree), 5);
    $view = $views->root(Views::TREE, $tree);
    Check::same($views->snapshot($view, 'tree'), $tree, 'Views are unaffected');
    $view->close();
    $copies->open();
    Check::that($works(), 'opening again restores the copies');
}
Check::same($open('probe_open', 'vo_copies_', 2, $package->constants['PROBE_ID']), 5, 'an open with another ABI version is refused');
$copies->open();
// A refused vo_open gives no context and changes nothing.
$holder = $package->alloc(4);
$refusedContext = [];
foreach (['the 64-bit package' => $views64, 'no package' => \str_repeat('0', 64)] as $whose => $wrong) {
    $status = $open('vo_open', 'vo_views_', 1, $wrong, $holder);
    $refusedContext[] = $status;
    Check::that($status !== 0 && $package->untouched($holder, 4), "a View context with the identity of $whose is refused with status $status and no context");
    Check::that($works(), 'and both halves still work');
}
$package->free($holder);

Check::same($views->counts()['owners'], 0, 'no owner is left');
Check::same($views->destroy(), Views::OK, 'the context is destroyed');
Check::same($copies->live(), 0, 'nothing is live at the end');
Check::report('loading', ['order' => $order, 'loaded' => $package->loaded, 'refusedContext' => $refusedContext, 'live' => $copies->live()]);
