<?php

/**
 * What PHP-Wasm holds when PHP works alone, with no package: the control
 * for lifecycle.php. host.mjs loads this file in the first run, calls
 * Control::phase() once in each run, and reads memory in between, the same
 * way.
 *
 * The phases, in order: php, wide and wideClosed twice, strings,
 * stringsDropped. The wide phase builds the widest tree and copies it twice.
 * The strings phase holds 160 MiB, which is more than the memory limit of
 * this PHP and more than the Wasm memory it starts with.
 */

declare(strict_types=1);

final class Control
{
    private static ?array $wide = null;

    private static array $strings = [];

    /** Run one phase. */
    public static function phase(string $phase): array
    {
        $result = match ($phase) {
            'php' => [
                'php' => PHP_VERSION, 'intSize' => PHP_INT_SIZE,
                'zendAlloc' => \getenv('USE_ZEND_ALLOC'), 'memoryLimit' => \ini_get('memory_limit'),
            ],
            'wide' => self::wide(),
            'strings' => self::strings(),
            'wideClosed', 'stringsDropped' => self::drop(),
        };
        $collector = \gc_status();
        return $result + ['held' => [
            'phpUsage' => \memory_get_usage(), 'phpReal' => \memory_get_usage(true), 'phpPeak' => \memory_get_peak_usage(true),
            'gcBuffer' => $collector['buffer_size'], 'gcThreshold' => $collector['threshold'],
            'gcRuns' => $collector['runs'], 'gcCollected' => $collector['collected'],
        ]];
    }

    /** A deep copy made by PHP stands in for a value the package returns. */
    private static function sum(): int
    {
        return \array_sum(\array_column(\unserialize(\serialize(self::$wide))['xs'], 'n'));
    }

    private static function wide(): array
    {
        self::$wide = ['kind' => 'children', 'xs' => \array_map(static fn(int $n): array => ['kind' => 'leaf', 'n' => $n], \range(1, 65535))];
        return ['leaves' => 65535, 'copySum' => self::sum(), 'snapshotSum' => self::sum()];
    }

    private static function strings(): array
    {
        for ($count = 0; $count < 4; ++$count) {
            self::$strings[] = \str_repeat('x', 40 * 1024 * 1024);
        }
        return ['bytes' => \array_sum(\array_map('strlen', self::$strings))];
    }

    private static function drop(): array
    {
        self::$wide = null;
        self::$strings = [];
        return [];
    }
}
