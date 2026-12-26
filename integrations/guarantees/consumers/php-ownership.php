<?php
declare(strict_types=0);
require __DIR__ . '/vendor/autoload.php';

use Brick\Math\BigInteger;
use LeanOwnedAggregates\LeanBridgeError;
use function LeanOwnedAggregates\{copy_value, echo_array, new_ticket, retain_ticket, serial, transfer_ticket};

function check(bool $ok, string $reason): void {
    if (!$ok) throw new RuntimeException($reason);
}
function reject(callable $call, int $status): void {
    try { $call(); }
    catch (LeanBridgeError $error) {
        check($error->getCode() === $status, 'Unexpected rejection status');
        return;
    }
    throw new RuntimeException('Expected rejection');
}

$borrow = $argv[2] === 'borrow';
$name = $borrow ? 'transfer_ticket' : 'retain_ticket';
$parameter = $argv[1] === 'reviewed' ? ($borrow ? 'owner0' : 'arg0') : ($borrow ? 'value' : 'ticket');
$fn = new ReflectionFunction('LeanOwnedAggregates\\' . $name);
check($fn->getParameters()[0]->getName() === $parameter, 'Named argument');
check(str_contains($fn->getDocComment(), 'Once Lean receives $' . $parameter), 'Transfer tooltip');
check(str_contains($fn->getDocComment(), 'Consumes ') &&
    str_contains($fn->getDocComment(), 'in $' . $parameter . ' at the Lean call boundary.'), 'Ownership hint');
$ticket = new_ticket(BigInteger::of(42), 'order');
$alias = $ticket;
$kept = $ticket->retain();
$view = $moved = null;
try {
    if ($borrow) {
        $owner = $argv[1] === 'reviewed' ? 'owner0' : 'ticket';
        $reader = new ReflectionFunction('LeanOwnedAggregates\\retain_ticket');
        check(str_contains($reader->getDocComment(), 'The result borrows from $' . $owner . '.'), 'Borrow tooltip');
        $list = copy_value([], parameterOf: ['echo_array', $argv[1] === 'reviewed' ? 'owner0' : 'value']);
        try {
            check($list->get() === [], 'Named selector');
        } finally {
            $list->close();
        }
        $view = retain_ticket($ticket);
        reject(fn() => transfer_ticket($view), 1);
        check(serial($ticket->get())->isEqualTo(42), 'Owner lost on rejection');
        $moved = transfer_ticket(...[$parameter => $ticket]);
        check($alias->closed() && $view->closed(), 'Borrow outlived transfer');
        check($moved->get()->sameIdentity($kept->get()), 'Ticket identity');
    } else {
        try {
            echo_array([$ticket, false]);
            throw new RuntimeException('Accepted a non-ticket');
        } catch (TypeError) {}
        check(serial($alias)->isEqualTo(42), 'Ticket lost on rejection');
        $moved = retain_ticket(...[$parameter => $ticket]);
        reject(fn() => serial($alias), 4);
        check($moved->sameIdentity($kept), 'Ticket identity');
    }
    $moved->close();
    $serial = (string) serial($borrow ? $kept->get() : $kept);
    check($serial === '42', 'Retained ticket lost');
} finally {
    $view?->close();
    $ticket->close();
    $moved?->close();
    $kept->close();
}
echo json_encode(['php'=>PHP_VERSION, 'operation'=>$name, 'parameter'=>$parameter, 'serial'=>$serial], JSON_THROW_ON_ERROR);
