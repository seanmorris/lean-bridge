<?php
declare(strict_types=0);
use Brick\Math\BigInteger;

$checks = 0;
for ($i = 0; $i < 10; ++$i) {
    if (!LeanNativeFin\mirror(BigInteger::of($i))->isEqualTo(9 - $i)) {
        throw new RuntimeException("unexpected mirror at $i");
    }
    ++$checks;
}
$last = BigInteger::of(2)->power(70)->minus(1);
$values = [
    (string) LeanNativeFin\only(BigInteger::of(0)),
    (string) LeanNativeFin\wrap(BigInteger::of(14)),
    (string) LeanNativeFin\succ_huge($last),
    LeanNativeFin\label(BigInteger::of(11), BigInteger::of(3), 'slot'),
];
foreach (['7', '0', (string) $last, 'slot:14'] as $i => $expected) {
    if ($values[$i] !== $expected) throw new RuntimeException("unexpected result at $i");
    ++$checks;
}
echo json_encode(['checks' => $checks, 'word_bits' => PHP_INT_SIZE * 8, 'php' => PHP_VERSION,
    'boundary' => 'direct-fin: ' . implode(' ', $values) . "\n"], JSON_THROW_ON_ERROR), "\n";
