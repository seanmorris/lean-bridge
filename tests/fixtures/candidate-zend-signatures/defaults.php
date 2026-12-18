<?php
declare(strict_types=0);
require 'vendor/autoload.php';

use Brick\Math\BigInteger;
use LeanDefaults\Some;
use function LeanDefaults\{natural,word,character,present,maybe};

$wide = BigInteger::of(2)->power(160)->plus(1);
$zero = BigInteger::of(0);
if (PHP_INT_SIZE !== 4 || !(present() instanceof Some) || !present()->value->isEqualTo(9)
    || present(null) !== null || !present(new Some($zero))->value->isEqualTo(0)
    || maybe() !== null || !word($zero)->isEqualTo(0) || character('🙂') !== '🙂'
    || !natural($wide)->isEqualTo($wide)) {
    throw new RuntimeException('Wasm optional argument or exact caller value changed');
}
echo natural(), "\n", natural($wide), "\n", word(), "\n";
