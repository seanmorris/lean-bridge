<?php

/**
 * Stack limits of PHP itself, with the native package underneath.
 * Run it as `php -d extension=ffi [-d setting=value] stack.php PACKAGE_ROOT MODE`.
 *
 * `main` copies the deepest value on the main stack. `fiber` does the same
 * inside a Fiber, whose stack size comes from the `fiber.stack_size`
 * setting. `far` hands over a value 5,000 levels deep on the main stack.
 * Each prints one JSON line, or the process dies and the harness records
 * how.
 *
 * `plain` loads no package at all. It builds and frees the 5,000-level
 * array inside a Fiber, to show what PHP alone does with such a value on a
 * small stack.
 */

declare(strict_types=1);

$deepArray = static function (int $steps): array {
    $tree = ['kind' => 'leaf', 'n' => 7];
    for ($step = 0; $step < $steps; ++$step) {
        $tree = ['kind' => 'children', 'xs' => [$tree]];
    }
    return $tree;
};
if ($argv[2] === 'plain') {
    $fiber = new \Fiber(static function () use ($deepArray): string {
        $far = $deepArray(5000);
        $far = null;
        return 'freed';
    });
    echo \json_encode(['mode' => 'plain', 'result' => $fiber->start() ?? $fiber->getReturn()]), "\n";
    exit(0);
}

require __DIR__ . '/Vo.php';

use Vo\Copies;
use Vo\Package;
use Vo\Refused;
use Vo\Views;

$package = new Package($argv[1]);
$copies = new Copies($package);
$views = new Views($package);
if ($argv[2] === 'far') {
    // Far past the limit the PHP layer stops walking before the package is asked.
    try {
        $copies->call('tree', $deepArray(5000));
        $result = 'accepted';
    } catch (\Throwable $error) {
        $result = \get_class($error);
    }
    echo \json_encode(['mode' => 'far', 'result' => $result, 'nativeCalls' => $copies->calls, 'live' => $copies->live()]), "\n";
    exit(0);
}
$work = static function () use ($copies, $views, $deepArray): array {
    // 63 steps is the deepest tree the package copies.
    $tree = $deepArray(63);
    $copied = $copies->call('tree', $tree) === $tree;
    try {
        $copies->call('tree', ['kind' => 'children', 'xs' => [$tree]]);
        $excess = 0;
    } catch (Refused $refusal) {
        $excess = $refusal->status;
    }
    $root = $views->root(Views::TREE, $tree);
    $snapshot = $views->snapshot($root, 'tree') === $tree;
    $visited = 0;
    $views->visit($root, static function () use (&$visited): void {
        ++$visited;
    });
    $root->close();
    return ['copied' => $copied, 'excessStatus' => $excess, 'snapshot' => $snapshot, 'visited' => $visited];
};
if ($argv[2] === 'fiber') {
    $fiber = new \Fiber($work);
    $result = $fiber->start() ?? $fiber->getReturn();
} else {
    $result = $work();
}
echo \json_encode(['mode' => $argv[2]] + $result + ['live' => $copies->live(), 'owners' => $views->counts()['owners']]), "\n";
