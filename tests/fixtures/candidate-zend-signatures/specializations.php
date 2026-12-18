<?php
declare(strict_types=0);
require 'vendor/autoload.php';

use Brick\Math\BigInteger;
use function LeanSpecialized\{echo_word,choose_word,first_text_word,double_nat,double_word};

if (PHP_INT_SIZE !== 4) throw new RuntimeException('Expected wasm32 PHP');
foreach (['echo', 'choose', 'first', 'duplicate'] as $open) {
    if (function_exists('LeanSpecialized\\' . $open)) throw new RuntimeException("Unexpected generic export: $open");
}
$w = fn(string $n) => BigInteger::of($n);
$wide = BigInteger::of(2)->power(130)->plus(7);
echo implode(',', [echo_word($w('4294967295')), choose_word(false, $w('99')), first_text_word('left', $w('0')),
    double_nat($wide), double_word($w('2147483649')), choose_word(true, $w('23'))]), "\n";
