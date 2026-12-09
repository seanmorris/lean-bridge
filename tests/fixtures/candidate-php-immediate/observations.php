<?php
declare(strict_types=1);
require __DIR__ . '/installed/vendor/autoload.php';
use LeanDials as D;

$counts = [D\counts()];
$empty = D\sequence(0);
$counts[] = D\counts();
if (iterator_to_array($empty) !== []) throw new LogicException('empty stream yielded an item');
$counts[] = D\counts();
$empty->close();
$counts[] = D\counts();
try {
    D\checked(0);
    throw new LogicException('missing factory error');
} catch (D\CheckedError $e) {
    $factory = [$e->declaration, $e->payload];
}
$items = [];
try {
    foreach (D\checked(1) as $item) $items[] = $item;
    throw new LogicException('missing step error');
} catch (D\CheckedStepError $e) {
    $step = [$e->declaration, $e->payload];
}
$units = iterator_to_array(D\units(4));
$recovered = iterator_to_array(D\sequence(2));
echo json_encode(compact('counts','factory','items','step','units','recovered'), JSON_THROW_ON_ERROR), "\n";
