<?php
declare(strict_types=0);
require __DIR__ . '/vendor/autoload.php';

use Brick\Math\BigInteger;
use LeanFinreplies\Some;
use function LeanFinreplies\{maybe, none0, wide, twice};

function checkValue(bool $ok): void {
    if (!$ok) throw new RuntimeException('incorrect bounded reply');
}
$wide = BigInteger::of('184467440737095516170');
checkValue(maybe(fn($i) => null)->isEqualTo(28));
checkValue(maybe(fn($i) => new Some(BigInteger::of(4)))->isEqualTo(200));
$seen = [];
checkValue(maybe(function ($i) use (&$seen) { $seen[] = (string)$i; return new Some($i); })->isEqualTo(100));
checkValue($seen === ['0', '1', '2', '3']);
checkValue(none0(fn($i) => null)->isEqualTo(11));
checkValue(wide(fn($i) => new Some($wide->minus(1)))->isEqualTo($wide));
checkValue(wide(fn($i) => null)->isEqualTo(0));
checkValue(twice(fn($i) => new Some(BigInteger::of(4)), fn($x) => $x->plus(1))->isEqualTo(101));
echo "option-fin-valid:8\n";
