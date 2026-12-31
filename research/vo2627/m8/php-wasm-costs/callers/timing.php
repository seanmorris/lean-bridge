<?php

/**
 * Measure the installed wasm32 package through the PHP client in one fresh
 * PHP-Wasm instance: the workload of ../python/timing.py, case for case.
 *
 * Arguments after the package root: the route, and an offset that rotates
 * the order of the cases. The tree has 128 leaves numbered 1 to 128. Three
 * cases read leaf 64, three read all 128 leaves. Every case checks its
 * answer, 64 or 8,256, and that the package holds one owner and nothing
 * else afterwards. Times are nanoseconds from hrtime, which is a float on
 * 32-bit PHP.
 */

declare(strict_types=1);

use Vo\Copies;
use Vo\Package;
use Vo\View;
use Vo\Views;

$clock = static fn(): float => (float) \hrtime(true);
$since = static fn(float $start): int|float => \round($clock() - $start);
$must = static function (bool $holds, string $what): void {
    if (!$holds) {
        throw new \RuntimeException($what);
    }
};
$start = $clock();
require __DIR__ . '/Vo.php';
$package = new Package($argv[1]);
$copies = new Copies($package);
$loaded = $since($start);
$tree = ['kind' => 'children', 'xs' => \array_map(static fn(int $n): array => ['kind' => 'leaf', 'n' => $n], \range(1, 128))];
$start = $clock();
$views = new Views($package);
$opened = $since($start);
$start = $clock();
$first = $copies->call('tree', $tree);
$copied = $since($start);
$must($first === $tree, 'first copy');
$start = $clock();
$root = $views->root(Views::TREE, $tree);
$created = $since($start);

// A borrowed child of a view, closed before the answer returns.
$leaf = static function (View $parent, int $index) use ($views): int {
    $child = $views->child($parent, $index);
    try {
        return $views->snapshot($child, 'tree')['n'];
    } finally {
        $child->close();
    }
};
$total = static fn(array $leaves): int => \array_sum(\array_column($leaves, 'n'));
$cases = [
    'one_copy' => static fn(): int => $copies->call('tree', $tree)['xs'][63]['n'],
    'one_fresh' => static function () use ($views, $tree, $leaf): int {
        $parent = $views->root(Views::TREE, $tree);
        try {
            return $leaf($parent, 63);
        } finally {
            $parent->close();
        }
    },
    'one_existing' => static fn(): int => $leaf($root, 63),
    'scan_copy' => static fn(): int => $total($copies->call('tree', $tree)['xs']),
    'scan_snapshot' => static fn(): int => $total($views->snapshot($root, 'tree')['xs']),
    'scan_children' => static function () use ($root, $leaf): int {
        $sum = 0;
        for ($index = 0; $index < 128; ++$index) {
            $sum += $leaf($root, $index);
        }
        return $sum;
    },
];
$names = \array_keys($cases);
$rounds = [];
for ($k = 0; $k < 12; ++$k) {
    $row = [];
    for ($i = 0; $i < 6; ++$i) {
        $j = ($i + $k + (int) $argv[3]) % 6;
        $start = $clock();
        $answer = $cases[$names[$j]]();
        $elapsed = $since($start);
        $must($answer === ($j < 3 ? 64 : 8256), "{$names[$j]} gave $answer");
        $counts = $views->counts();
        $must($counts['owners'] === 1 && $counts['live'] === 1 && $copies->live() === 0, 'left something open');
        $row[] = [$names[$j], $elapsed, $answer];
    }
    if ($k >= 3) {
        $rounds[] = $row;
    }
}
$root->close();
$counts = $views->counts();
$must($counts['owners'] === 0 && $counts['live'] === 0, 'an owner is left');
$start = $clock();
$status = $views->destroy();
$closed = $since($start);
$must($status === Views::OK, "destroy gave $status");
echo \json_encode([
    'route' => $argv[2], 'arrived' => $package->loaded, 'php' => PHP_VERSION, 'load' => $loaded, 'open' => $opened,
    'firstCopy' => $copied, 'root' => $created, 'close' => $closed, 'rounds' => $rounds,
    'final' => ['owners' => $counts['owners'], 'slots' => $counts['live'], 'passes' => $counts['passes'], 'snapshots' => $counts['snapshots']],
]), "\n";
