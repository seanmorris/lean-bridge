<?php
/** Measure an installed client. Every result is validated before the caller prints a record. */
declare(strict_types=1);
require __DIR__ . '/Vo.php';

use Vo\Package;
use Vo\Views;
use Vo\Copies;
use Vo\Refused;

function verify(bool $valid): void
{
    if (!$valid) {
        throw new RuntimeException('Invalid PHP measurement');
    }
}
function memory(): array
{
    gc_collect_cycles();
    if (PHP_INT_SIZE === 4) {
        return ['heapUsed' => memory_get_usage(), 'arena' => memory_get_usage(true)];
    }
    preg_match('/^Rss:\s+(\d+) kB/m', file_get_contents('/proc/self/smaps_rollup'), $matches);
    return ['rss' => (int) $matches[1] * 1024, 'heapUsed' => memory_get_usage()];
}
function now(): float
{
    return hrtime(true) / 1e6;
}
$tree = ['kind' => 'children', 'xs' => array_map(static fn ($i) => ['kind' => 'leaf', 'n' => $i], range(0, 127))];
$sum = static fn ($value) => array_sum(array_column($value['xs'], 'n'));
$before = memory();
$begin = now();
$wasm = PHP_INT_SIZE === 4;
$package = $wasm ? new Package($argv[1]) : new Package($argv[1], $argv[2] === 'views,copies');
$copies = new Copies($package);
$init = now();
verify($copies->call('tree', $tree) === $tree);
$first = now();
$s = new Views($package);
$opened = now();
$root = $s->root(Views::TREE, $tree);
$ready = now();
$held = memory();
if ($wasm) {
    verify($package->loaded === ['copies' => $argv[2], 'views' => $argv[2]]);
} else {
    $libs = [];
    foreach (file('/proc/self/maps') as $line) {
        if (preg_match('~(/\S+/(?:libleanshared|libvo_graph|libvo_copies|libvo_views)\.so)$~', $line, $match)) {
            $libs[$match[1]] = true;
        }
    }
    verify(count($libs) === 4);
    foreach (array_keys($libs) as $path) {
        verify(dirname($path) === realpath($argv[1] . '/lib'));
    }
}
$read = static function (int $index) use ($root, $s): int {
    $child = $s->child($root, $index);
    try {
        return $s->snapshot($child, 'tree')['n'];
    } finally {
        $child->close();
    }
};
$batches = [];
foreach (['one', 'all'] as $name) {
    $one = $name === 'one';
    $count = $one ? 16 : 4;
    $want = $one ? 127 : 8128;
    $get = static fn ($value) => $one ? $value['xs'][127]['n'] : $sum($value);
    $methods = [
        static fn () => $get($copies->call('tree', $tree)),
        static fn () => $get($s->snapshot($root, 'tree')),
        static function () use ($one, $read) {
            if ($one) {
                return $read(127);
            }
            $value = 0;
            for ($i = 0; $i < 128; ++$i) {
                $value += $read($i);
            }
            return $value;
        }
    ];
    foreach ($methods as $method) {
        verify($method() === $want);
    }
    for ($batch = 0; $batch < 6; ++$batch) {
        $ms = [0, 0, 0];
        for ($step = 0; $step < 3; ++$step) {
            $index = ($batch + $step) % 3;
            $time = now();
            for ($i = 0; $i < $count; ++$i) {
                verify($methods[$index]() === $want);
            }
            $ms[$index] = now() - $time;
        }
        $batches[] = compact('name', 'count', 'ms');
    }
}
$next = $s->root(Views::TREE, ['kind' => 'leaf', 'n' => 256]);
$effects = [];
foreach ([
    'pass' => static fn () => $s->pass(Views::TREE, $root)->close(),
    'edit' => static fn () => $s->replaceElement($root, 0, $next)->close(),
    'miss' => static function () use ($s, $root) {
        try {
            $s->child($root, 128);
            verify(false);
        } catch (Refused $e) {
            verify($e->status === Views::MISSING);
        }
    },
] as $name => $action) {
    for ($batch = 0; $batch < 6; ++$batch) {
        $t = now();
        for ($i = 0; $i < 8; ++$i) {
            $action();
        }
        $effects[$name][] = now() - $t;
    }
}
$edited = $s->replaceElement($root, 0, $next);
verify($sum($s->snapshot($edited, 'tree')) === 8384 && $s->snapshot($root, 'tree') === $tree);
$edited->close();
$next->close();
$loaded = memory();
// A failed retain must not enter the callback or leave a busy guard.
$s->failAfter(0);
try {
    if ($wasm) {
        $s->retain($root);
    } else {
        $s->visit($root, static fn () => verify(false));
    }
    verify(false);
} catch (Refused $e) {
    verify($e->status === Views::ALLOC);
} finally {
    $s->failAfter(-1);
}
if ($wasm) {
    $s->visit($root, static fn () => verify($s->destroy() === Views::BUSY));
} else {
    $nest = static function (int $n) use (&$nest, $s, $root): void {
        $s->visit($root, static function () use ($n, &$nest, $s) {
            verify($s->destroy() === Views::BUSY);
            if ($n > 1) {
                $nest($n - 1);
            }
        });
    };
    $nest(128);
    try {
        $nest(129);
        verify(false);
    } catch (Refused $e) {
        verify($e->status === Views::LIMIT);
    }
    $fiber = static fn () => new Fiber(static fn () => $s->visit($root, static fn () => Fiber::suspend()));
    $a = $fiber();
    $b = $fiber();
    $a->start();
    $b->start();
    verify($s->counts()['owners'] === 3 && $s->destroy() === Views::BUSY);
    $a->resume();
    verify($s->counts()['owners'] === 2 && $s->destroy() === Views::BUSY);
    unset($b);
    gc_collect_cycles();
}
verify($s->counts()['owners'] === 1 && $read(127) === 127);
$t = now();
$root->close();
$release = now() - $t;
$empty = memory();
$final = $s->counts() + ['allocations' => $copies->live()];
verify(!$final['owners'] && !$final['live'] && !$final['allocations'] && $final['passes'] === 48);
$t = now();
verify($s->destroy() === Views::OK);
$close = now() - $t;
$after = memory();
echo json_encode([
    'php' => PHP_VERSION, 'order' => $argv[2], 'libraries' => $wasm ? count($package->loaded) : count($libs), 'init' => $init - $begin,
    'firstCopy' => $first - $init, 'open' => $opened - $first, 'root' => $ready - $opened,
    'batches' => $batches, 'effects' => $effects, 'release' => $release, 'close' => $close, 'final' => $final,
    'memory' => compact('before', 'held', 'loaded', 'empty', 'after'),
    'faults' => $wasm ? ['allocation', 'busy'] : ['allocation', 'nesting', 'suspended callback', 'abandoned fiber']
], JSON_THROW_ON_ERROR | JSON_PRETTY_PRINT), "\n";
