<?php
declare(strict_types=0);
require 'vendor/autoload.php';

use Brick\Math\BigInteger;
use LeanDefaults\Some;
use function LeanDefaults\{natural,word,character,present,maybe};

$wide = BigInteger::of(2)->power(160)->plus(1);
if (!(present() instanceof Some) || present()->value !== 9 || present(null) !== null
    || present(new Some(0))->value !== 0 || maybe() !== null || word(0) !== 0
    || character('🙂') !== '🙂' || !natural($wide)->isEqualTo($wide)) {
    throw new RuntimeException('Omission, explicit empty, zero, or caller value changed');
}
echo natural(), "\n", natural($wide), "\n", word(), "\n";
