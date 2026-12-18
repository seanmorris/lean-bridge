<?php
declare(strict_types=0);
require 'vendor/autoload.php';

use function LeanDirectprooferasure\keep;

function check(bool $condition): void {
    if (!$condition) throw new RuntimeException('Proof-erasure boundary mismatch');
}
$word = __WORD_CONSTRUCTOR__;
$values = [];
foreach (['0', '2147483647', '4294967295'] as $value) {
    $actual = keep($word($value));
    check((string) $actual === $value);
    $values[] = (string) $actual;
}
foreach (['_before', '_after'] as $proof) {
    $refused = false;
    try { keep(...[$proof => true, '__PARAMETER__' => $word('0')]); }
    catch (Error $error) {
        $refused = str_contains($error->getMessage(), 'Unknown named parameter $' . $proof);
    }
    check($refused);
}
foreach (['-1', '4294967296'] as $invalid) {
    $refused = false;
    try { keep($word($invalid)); }
    catch (Throwable $error) { $refused = true; }
    check($refused);
}
check((string) keep($word('42')) === '42');
echo 'proof-boundary:' . implode(',', $values) . ";proofs:2;range:2;recovered:42\n";
