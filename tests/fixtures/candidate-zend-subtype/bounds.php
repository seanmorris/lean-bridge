<?php
declare(strict_types=0);
require 'vendor/autoload.php';
use Brick\Math\BigInteger;
use LeanSubtypes\LeanBridgeError;
use function LeanSubtypes\{clamp, first_even, half, join, mix, pad, scale, second_even, zero_even};

$checks = 0;
function check($ok, string $label): void {
    if (!$ok) throw new RuntimeException($label);
    ++$GLOBALS['checks'];
}
function refused(callable $call, string $reason): bool {
    try { $call(); }
    catch (LeanBridgeError $e) { return $e->getCode() === 1 && $e->getMessage() === $reason; }
    return false;
}
$n = fn ($value) => BigInteger::of($value);
$odd = $n(2)->power(96)->plus(1);
$even = pad($odd);
check($even->isEqualTo($odd->multipliedBy(2)) && half($even)->isEqualTo($odd), 'wide result can re-enter checked input');
check(refused(fn () => first_even($odd), 'arg0 was rejected by Subtypes.checkedEven'), 'odd input is refused');
check(second_even($odd)->isEqualTo($even) && $odd->isEqualTo($n(2)->power(96)->plus(1)), 'normalizer preserves input');
check(zero_even()->isEqualTo(0) && half(zero_even())->isEqualTo(0), 'zero result round-trip');
check(clamp($n(99))->isEqualTo(99) && clamp($n(100))->isEqualTo(100) && clamp($n(101))->isEqualTo(100), 'clamp boundary');
check(scale($n(-2), $n(-128))->isEqualTo(256) && scale($n(-2), $n(127))->isEqualTo(-254), 'signed endpoints');
check(refused(fn () => scale($n(-2), $n(128)), 'arg1 was rejected by Subtypes.checkedSmall'), 'signed rejection');
check(refused(fn () => join('a', ''), 'arg1 was rejected by Subtypes.checkedWord') && join('a', "\0") === "a\0", 'late refusal and recovery');
check(refused(fn () => mix($odd, $n(10)), 'arg1 is not below its Fin 10 bound') && mix($n(2), $n(9))->isEqualTo(11), 'adjacent Fin check recovers');
echo "subtype-boundaries:$checks\n";
