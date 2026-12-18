<?php
declare(strict_types=0);
require 'vendor/autoload.php';

use Brick\Math\BigInteger;
use LeanStructuralsubtypes\LeanBridgeError;
use function LeanStructuralsubtypes\scalar;

echo scalar(BigInteger::of('1361129467683753853853498429727072845831')), "\n";
try {
    scalar(BigInteger::of(0));
    throw new RuntimeException('accepted zero');
} catch (LeanBridgeError $e) {
    if ($e->getCode() !== 1 || $e->getMessage() !== 'arg0 was rejected by StructuralSubtypes.checkedPositive') throw $e;
    echo "checkedPositive rejected zero\n";
}
echo scalar(BigInteger::of(1)), "\n";
