<?php
declare(strict_types=0);
require __DIR__ . '/vendor/autoload.php';

use Brick\Math\BigInteger;
use LeanFinreplies\Some;
use function LeanFinreplies\{maybe, none0, wide, twice};

function checkValue(bool $ok): void {
    if (!$ok) throw new RuntimeException('incorrect rejection or recovery');
}
function reject(BigInteger $bound, callable $operation): void {
    try { $operation(); }
    catch (Throwable $e) {
        if (str_contains($e->getMessage(), 'callback result') && str_contains($e->getMessage(), "Fin $bound bound")) return;
        throw $e;
    }
    throw new RuntimeException('accepted an invalid callback reply');
}
$wide = BigInteger::of('184467440737095516170');
foreach ([BigInteger::of(5), BigInteger::of(2)->power(200)] as $bad) {
    $seen = [];
    $first = function($i) use ($bad, &$seen) { $seen[] = (string)$i; return new Some($i->isEqualTo(2) ? $bad : $i); };
    reject(BigInteger::of(5), fn() => maybe($first));
    checkValue($seen === ['0', '1', '2']);
    checkValue(maybe(fn($i) => new Some(BigInteger::of(4)))->isEqualTo(200));
}
reject(BigInteger::of(0), fn() => none0(fn($i) => new Some(BigInteger::of(0))));
checkValue(none0(fn($i) => null)->isEqualTo(11));
foreach ([$wide, $wide->plus(1)] as $bad) {
    reject($wide, fn() => wide(fn($i) => new Some($bad)));
    checkValue(wide(fn($i) => new Some($wide->minus(1)))->isEqualTo($wide));
}
$after = [];
$next = function($x) use (&$after) { $after[] = (string)$x; return $x->plus(1); };
reject(BigInteger::of(5), fn() => twice(fn($i) => new Some(BigInteger::of(5)), $next));
checkValue($after === []);
checkValue(twice(fn($i) => new Some(BigInteger::of(4)), $next)->isEqualTo(101) && $after === ['50']);
echo "option-fin-bounds:6-refused:6-recovered:continuation-suppressed\n";
