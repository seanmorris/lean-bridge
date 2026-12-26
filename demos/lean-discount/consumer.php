<?php
declare(strict_types=1);

use Brick\Math\BigInteger;
use LeanDiscount as Api;

require 'vendor/autoload.php';

function expect(bool $passed, string $name): void
{
    if (!$passed) {
        throw new RuntimeException("Mismatch: " . $name);
    }
}

$vectors = json_decode(stream_get_contents(STDIN), true, flags: JSON_THROW_ON_ERROR);
foreach ($vectors as $v) {
    $name = $v['name'];
    $items = array_map(static fn ($i) =>
        new Api\Item($i[0], BigInteger::of($i[1]), BigInteger::of($i[2]), $i[3]), $v['items']);
    $order = new Api\Order($v['currency'], $items, BigInteger::of($v['discount']));
    $result = Api\allocate_discount($order);
    if (isset($v['error'])) {
        expect($result instanceof Api\Err && $result->value === $v['error'], $name);
        continue;
    }
    expect($result instanceof Api\Ok, $name);
    $allocation = $result->value;
    expect($allocation->currency === $order->currency && count($allocation->lines) === count($items), $name);
    foreach ($allocation->lines as $i => $line) {
        expect($line->id === $items[$i]->id && $line->quantity->isEqualTo($items[$i]->quantity), $name);
        expect([(string)$line->discount, (string)$line->paid] === $v['lines'][$i], $name);
    }
    expect(Api\validate_allocation($order, $allocation), $name);
    expect(!Api\validate_allocation($order, new Api\Allocation('XXX', $allocation->lines)), $name);
    $counts = [];
    $checkout = Api\prepare($order, $allocation)->value;
    try {
        foreach ($v['returns'] as $step) {
            [$id, $count, $amount] = $step;
            $previous = $counts[$id] ?? BigInteger::of(0);
            $request = new Api\ReturnRequest($id, $previous, BigInteger::of($count));
            $result = Api\calculate_refund($order, $allocation, $request);
            expect($result == Api\refund_prepared($checkout, $request), $name);
            if (!isset($step[3])) {
                expect($result instanceof Api\Err && $result->value === $amount, $name);
                continue;
            }
            expect($result instanceof Api\Ok, $name);
            $refund = $result->value;
            expect($refund->returned->isEqualTo(BigInteger::max($previous, $request->target)), $name);
            expect((string)$refund->amount === $amount && (string)$refund->cumulative === $step[3], $name);
            $counts[$id] = $refund->returned;
        }
    } finally {
        $checkout->close();
    }
}
echo 'PHP: ', count($vectors), " orders passed\n";
