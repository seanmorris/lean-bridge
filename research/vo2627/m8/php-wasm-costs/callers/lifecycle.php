<?php

/**
 * Memory, failure recovery and cleanup of the wasm32 package through the
 * PHP client, one phase at a time.
 *
 * PHP-Wasm keeps one PHP request open from one run to the next, with its
 * classes and their static values. host.mjs loads this file in the first
 * run, calls Lifecycle::phase() once in each run, and reads the memory of
 * the Wasm instance and of the Node process in between, which PHP cannot
 * see. The file is compiled once, so that a later run adds no code.
 *
 * Every phase returns what it measured, and under `held` what the package
 * and PHP say they hold. PHP's own memory functions are part of that,
 * because in this PHP they answer zero. PHP's cycle collector still counts:
 * its root buffer is the one thing of PHP's own whose size PHP reports here.
 *
 * The phases, in order: open, first, warm, rounds (500 rounds, any number
 * of times), idle, cases, failures, cases, wide and wideClosed (any number
 * of times), widest, close. After a refresh of the instance: again.
 */

declare(strict_types=1);

use Vo\Copies;
use Vo\Package;
use Vo\Refused;
use Vo\View;
use Vo\Views;

require_once __DIR__ . '/Vo.php';

final class Lifecycle
{
    private const CASES = ['one_copy', 'one_fresh', 'one_existing', 'scan_copy', 'scan_snapshot', 'scan_children'];

    /** The widest tree the package accepts. */
    private const LEAVES = 65535;

    private static ?Package $package = null;

    private static ?Copies $copies = null;

    private static ?Views $views = null;

    /** The tree of 128 leaves, and the root that stays open over it. */
    private static array $tree = [];

    private static ?View $root = null;

    /** The widest tree and its root, between the phases wide and wideClosed. */
    private static ?array $wide = null;

    private static ?View $big = null;

    /** Run one phase. */
    public static function phase(string $directory, string $phase): array
    {
        $result = match ($phase) {
            'open' => self::open($directory),
            'first' => self::first(),
            'warm' => self::rounds(100),
            'rounds' => self::rounds(500),
            'idle' => [],
            'cases' => self::cases(),
            'failures' => ['recovery' => self::failures()],
            'wide' => self::wide(),
            'wideClosed' => self::wideClosed(),
            'widest' => self::widest(),
            'close' => self::close(),
            'again' => self::again($directory),
        };
        return $result + ['held' => self::held()];
    }

    private static function must(bool $holds, string $what): void
    {
        if (!$holds) {
            throw new \RuntimeException($what);
        }
    }

    private static function clock(): float
    {
        return (float) \hrtime(true);
    }

    private static function since(float $start): int|float
    {
        return \round(self::clock() - $start);
    }

    private static function leaves(int $count): array
    {
        return ['kind' => 'children', 'xs' => \array_map(static fn(int $n): array => ['kind' => 'leaf', 'n' => $n], \range(1, $count))];
    }

    private static function total(array $leaves): int
    {
        return \array_sum(\array_column($leaves, 'n'));
    }

    /** The package holds this many owners, and nothing else. */
    private static function steady(int $owners): void
    {
        $counts = self::$views->counts();
        self::must($counts['owners'] === $owners && $counts['live'] === $owners && self::$copies->live() === 0, 'left something open');
    }

    /** What the package, PHP's memory functions and PHP's collector report. */
    private static function held(): array
    {
        $held = ['owners' => null, 'slots' => null];
        if (self::$views !== null) {
            $counts = self::$views->counts();
            $held = ['owners' => $counts['owners'], 'slots' => $counts['live']];
        }
        $collector = \gc_status();
        return $held + [
            'live' => self::$copies->live(), 'blocks' => self::$package->blocks(),
            'phpUsage' => \memory_get_usage(), 'phpReal' => \memory_get_usage(true), 'phpPeak' => \memory_get_peak_usage(true),
            'gcBuffer' => $collector['buffer_size'], 'gcThreshold' => $collector['threshold'],
            'gcRuns' => $collector['runs'], 'gcCollected' => $collector['collected'],
        ];
    }

    private static function open(string $directory): array
    {
        self::$package = new Package($directory);
        self::$copies = new Copies(self::$package);
        self::$views = new Views(self::$package);
        self::$tree = self::leaves(128);
        return [
            'php' => PHP_VERSION, 'arrived' => self::$package->loaded,
            'zendAlloc' => \getenv('USE_ZEND_ALLOC'), 'memoryLimit' => \ini_get('memory_limit'),
        ];
    }

    private static function first(): array
    {
        self::must(self::$copies->call('tree', self::$tree) === self::$tree, 'first copy');
        self::$root = self::$views->root(Views::TREE, self::$tree);
        return [];
    }

    /** A borrowed child of a view, closed before the answer returns. */
    private static function leaf(View $parent, int $index): int
    {
        $child = self::$views->child($parent, $index);
        try {
            return self::$views->snapshot($child, 'tree')['n'];
        } finally {
            $child->close();
        }
    }

    /** One leaf through a root that is opened for it and closed again. */
    private static function fresh(): int
    {
        $parent = self::$views->root(Views::TREE, self::$tree);
        try {
            return self::leaf($parent, 63);
        } finally {
            $parent->close();
        }
    }

    /** All 128 leaves, one child at a time. */
    private static function children(): int
    {
        $sum = 0;
        for ($index = 0; $index < 128; ++$index) {
            $sum += self::leaf(self::$root, $index);
        }
        return $sum;
    }

    /** One case of the workload of timing.php. */
    private static function read(string $case): int
    {
        return match ($case) {
            'one_copy' => self::$copies->call('tree', self::$tree)['xs'][63]['n'],
            'one_fresh' => self::fresh(),
            'one_existing' => self::leaf(self::$root, 63),
            'scan_copy' => self::total(self::$copies->call('tree', self::$tree)['xs']),
            'scan_snapshot' => self::total(self::$views->snapshot(self::$root, 'tree')['xs']),
            'scan_children' => self::children(),
        };
    }

    /** Run every case once and return its time. Each answer is checked. */
    private static function round(): array
    {
        $times = [];
        foreach (self::CASES as $j => $name) {
            $start = self::clock();
            $answer = self::read($name);
            $times[$name] = self::since($start);
            self::must($answer === ($j < 3 ? 64 : 8256), "$name gave $answer");
            self::steady(1);
        }
        return $times;
    }

    private static function rounds(int $count): array
    {
        for ($left = $count; $left > 0; --$left) {
            self::round();
        }
        return ['rounds' => $count];
    }

    /** Nine rounds, and the median time of each case. */
    private static function cases(): array
    {
        $rows = [];
        for ($count = 0; $count < 9; ++$count) {
            $rows[] = self::round();
        }
        $medians = [];
        foreach (self::CASES as $name) {
            $times = \array_column($rows, $name);
            \sort($times);
            $medians[$name] = $times[4];
        }
        return $medians;
    }

    /** The status a refused call carries. */
    private static function status(callable $attempt): int
    {
        try {
            $attempt();
        } catch (Refused $refusal) {
            return $refusal->status;
        }
        throw new \RuntimeException('accepted');
    }

    /**
     * Six failures. After each, a read of leaf 64 must work, and the package
     * must hold exactly what it held before.
     */
    private static function failures(): array
    {
        $copies = self::$copies;
        $views = self::$views;
        $tree = self::$tree;
        $deep = ['kind' => 'leaf', 'n' => 7];
        for ($step = 0; $step < 64; ++$step) {
            $deep = ['kind' => 'children', 'xs' => [$deep]];
        }
        $attempts = [
            'a value the package refuses' => static fn(): array => [
                'status' => self::status(static fn() => $copies->call('checked', ['item' => 1, 'count' => 0])),
            ],
            'a tree one step too deep' => static fn(): array => ['status' => self::status(static fn() => $copies->call('tree', $deep))],
            'allocations that fail during a copy' => static function () use ($copies, $tree): array {
                for ($failed = 0;; ++$failed) {
                    $copies->failAfter($failed);
                    try {
                        $copied = $copies->call('tree', $tree);
                        $copies->failAfter(-1);
                        self::must($copied === $tree, 'wrong copy');
                        return ['status' => 3, 'failures' => $failed];
                    } catch (Refused $refusal) {
                        $copies->failAfter(-1);
                        self::must($refusal->status === 3 && $copies->live() === 0, "status {$refusal->status}");
                    }
                }
            },
            'an allocation that fails for a new root' => static function () use ($views, $tree): array {
                $views->failAfter(0);
                try {
                    return ['status' => self::status(static fn() => $views->root(Views::TREE, $tree))];
                } finally {
                    $views->failAfter(-1);
                }
            },
            'a borrow used after its owner closed' => static function () use ($views, $tree): array {
                $parent = $views->root(Views::TREE, $tree);
                $child = $views->child($parent, 0);
                $parent->close();
                return ['status' => self::status(static fn() => $views->snapshot($child, 'tree'))];
            },
            'an error raised inside a visit block' => static function () use ($views): array {
                try {
                    $views->visit(self::$root, static function (): void {
                        throw new \DomainException('raised inside');
                    });
                } catch (\DomainException $error) {
                    return ['raised' => $error->getMessage()];
                }
                throw new \RuntimeException('nothing was raised');
            },
        ];
        $recovery = [];
        foreach ($attempts as $name => $attempt) {
            $start = self::clock();
            $outcome = $attempt();
            $elapsed = self::since($start);
            $start = self::clock();
            $answer = self::leaf(self::$root, 63);
            $recovered = self::since($start);
            self::must($answer === 64, "$name: the next read gave $answer");
            self::steady(1);
            $recovery[] = ['case' => $name] + $outcome + ['failureNs' => $elapsed, 'nextReadNs' => $recovered];
        }
        return $recovery;
    }

    /** Copy the widest tree, open a root over it, and read it in one snapshot. */
    private static function wide(): array
    {
        self::$wide = self::leaves(self::LEAVES);
        $start = self::clock();
        $sum = self::total(self::$copies->call('tree', self::$wide)['xs']);
        $copyTime = self::since($start);
        $start = self::clock();
        self::$big = self::$views->root(Views::TREE, self::$wide);
        $rootTime = self::since($start);
        $start = self::clock();
        $seen = self::total(self::$views->snapshot(self::$big, 'tree')['xs']);
        $snapshotTime = self::since($start);
        self::steady(2);
        return [
            'leaves' => self::LEAVES, 'copySum' => $sum, 'snapshotSum' => $seen,
            'copyNs' => $copyTime, 'rootNs' => $rootTime, 'snapshotNs' => $snapshotTime,
        ];
    }

    private static function wideClosed(): array
    {
        self::$big->close();
        self::$big = null;
        self::$wide = null;
        self::steady(1);
        return [];
    }

    /** The client adds no limit of its own: the package refuses one more leaf. */
    private static function widest(): array
    {
        $wider = self::leaves(self::LEAVES + 1);
        try {
            self::$copies->call('tree', $wider);
        } catch (Refused $refusal) {
            self::steady(1);
            return ['leaves' => self::LEAVES, 'refusedAt' => self::LEAVES + 1, 'refusal' => "status {$refusal->status}"];
        }
        throw new \RuntimeException('one more leaf was accepted');
    }

    /** Close the root and the session, and let PHP destroy the client's objects. */
    private static function close(): array
    {
        self::$root->close();
        self::$root = null;
        $counts = self::$views->counts();
        self::must($counts['owners'] === 0 && $counts['live'] === 0, 'an owner is left');
        $result = ['destroy' => self::$views->destroy(), 'live' => self::$copies->live()];
        self::$views = null;
        self::$tree = [];
        \gc_collect_cycles();
        return $result;
    }

    /**
     * A refresh ended the first request. Nothing of it is left in PHP, and
     * an extension that dl() loaded has to be loaded again. A second session
     * must work in the memory the first one gave back.
     */
    private static function again(string $directory): array
    {
        $result = ['arrived' => self::open($directory)['arrived']];
        self::first();
        $result['leaf'] = self::leaf(self::$root, 63);
        $result['sum'] = self::total(self::$views->snapshot(self::$root, 'tree')['xs']);
        $result['copied'] = self::$copies->call('tree', self::$tree) === self::$tree;
        return $result + self::close();
    }
}
