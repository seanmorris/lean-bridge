<?php

/**
 * Shared counting for the PHP callers. A failed check ends the run with
 * status 1 and names its label. A refusal is counted only when the call
 * really threw one of the expected kinds.
 */

declare(strict_types=1);

namespace Vo;

final class Check
{
    public static int $checks = 0;
    public static int $rejected = 0;
    /** @var array<string, int> Refusals by the layer that produced them. */
    public static array $layers = ['php' => 0, 'native' => 0];
    /** @var callable|null Runs after every refusal: a valid call that must still work. */
    public static $recover = null;

    public static function that(bool $passed, string $label): void
    {
        if (!$passed) {
            \fwrite(STDERR, 'check ' . (self::$checks + 1) . " failed: $label\n");
            exit(1);
        }
        ++self::$checks;
    }

    public static function same(mixed $actual, mixed $expected, string $label): void
    {
        self::that($actual === $expected, $label);
    }

    /**
     * The attempt must throw. `$status` names the native status expected,
     * `'php'` means the PHP layer must refuse before any native call, and
     * null accepts a refusal from either layer.
     */
    public static function refused(string $label, callable $attempt, int|string|null $status = null): ?int
    {
        $seen = null;
        try {
            $attempt();
            self::that(false, "$label was accepted");
        } catch (Refused $refusal) {
            $seen = $refusal->status;
            self::that($status === null || $status === $seen, "$label gave status $seen");
            ++self::$layers['native'];
        } catch (\TypeError | \ValueError | \ArgumentCountError $error) {
            self::that($status === null || $status === 'php', "$label was refused in PHP: " . $error->getMessage());
            ++self::$layers['php'];
        }
        ++self::$checks;
        ++self::$rejected;
        if (self::$recover !== null) {
            (self::$recover)();
        }
        return $seen;
    }

    /** The largest size a predicate accepts, found without assuming where the line is. */
    public static function largest(callable $accepts, int $cap): int
    {
        self::that($accepts(0), 'the smallest value is accepted');
        $low = 0;
        $high = 1;
        while ($high <= $cap && $accepts($high)) {
            $low = $high;
            $high *= 2;
        }
        self::that($high <= $cap, 'a refusal exists below the search cap');
        while ($high - $low > 1) {
            $middle = \intdiv($low + $high, 2);
            if ($accepts($middle)) {
                $low = $middle;
            } else {
                $high = $middle;
            }
        }
        return $low;
    }

    /** @param array<string, mixed> $more */
    public static function report(string $suite, array $more = []): void
    {
        echo \json_encode([
            'host' => 'php-ffi', 'suite' => $suite, 'php' => PHP_VERSION, 'intSize' => PHP_INT_SIZE,
            'checks' => self::$checks, 'rejected' => self::$rejected, 'refusedBy' => self::$layers,
        ] + $more, JSON_UNESCAPED_SLASHES), "\n";
    }
}
