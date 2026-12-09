<?php
declare(strict_types=0);
use Brick\Math\BigInteger;
require 'vendor/autoload.php';

for ($i = 0; $i < 10; ++$i) {
    if (!LeanNativeFin\mirror(BigInteger::of($i))->isEqualTo(9 - $i)) {
        throw new RuntimeException("unexpected mirror at $i");
    }
}
$last = BigInteger::of(2)->power(70)->minus(1);
echo "direct-fin: ", LeanNativeFin\only(BigInteger::of(0)), " ",
    LeanNativeFin\wrap(BigInteger::of(14)), " ", LeanNativeFin\succ_huge($last), " ",
    LeanNativeFin\label(BigInteger::of(11), BigInteger::of(3), 'slot'), "\n";
