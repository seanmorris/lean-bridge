<?php
declare(strict_types=0);
require 'vendor/autoload.php';

use Brick\Math\BigInteger;
use function LeanSpecialized\{echo_word,choose_word,first_text_word,double_nat,double_word};

foreach (['echo', 'choose', 'first', 'duplicate'] as $name) {
    if (function_exists('LeanSpecialized\\' . $name)) {
        throw new RuntimeException("Unexpected unspecialized function: $name");
    }
}
$wide = BigInteger::of(2)->power(130)->plus(7);
echo implode(',', [echo_word(4294967295), choose_word(false, 99), first_text_word('left', 0),
    double_nat($wide), double_word(2147483649), choose_word(true, 23)]), "\n";
