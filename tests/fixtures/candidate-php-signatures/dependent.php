<?php
declare(strict_types=0);
require 'vendor/autoload.php';

use Brick\Math\BigInteger;
use LeanDependentfin\LeanBridgeError;
use function LeanDependentfin\{mirror,label};

$bound = BigInteger::of(2)->power(130);
$start = $bound->plus(1);
echo mirror($bound, $bound->minus(1)), "\n";
try {
    label($start, $bound, $bound, 'edge');
    throw new RuntimeException('Dependent Fin accepted a value equal to its bound');
} catch (LeanBridgeError $error) {
    if ($error->getCode() !== 1 || $error->getMessage() !== 'arg2 is not below its dependent Fin bound arg1') {
        throw $error;
    }
    echo $error->getMessage(), "\n";
}
echo label($bound, $start, $bound, 'edge'), "\n";
