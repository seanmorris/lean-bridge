<?php
declare(strict_types=0);
require 'vendor/autoload.php';

use Brick\Math\BigInteger as Integer;
use LeanIntervals\Interval;
use LeanIntervals\Checked\WidthInput;
use function LeanIntervals\width;
use function LeanCallbacksubtypes\{call_host, with_recovery};
use function LeanOwnedAggregates\{new_ticket, retain_ticket, transfer_ticket, serial};

$reviewed = $argv[1] === 'reviewed';
$example = $argv[2];
[$operation, $ordinary, $alternate] = match ($example) {
    'intervals' => ['LeanIntervals\width', 'value', 'interval'],
    'borrow' => ['LeanOwnedAggregates\transfer_ticket', 'value', 'owner0'],
    'transfer' => ['LeanOwnedAggregates\retain_ticket', 'ticket', 'arg0'],
    'callbacksubtypes' => ['LeanCallbacksubtypes\call_host', 'callback', 'handler'],
};
$parameter = $reviewed ? $alternate : $ordinary;
$other = $reviewed ? $ordinary : $alternate;
$observed = [];
function observe(string $position, callable $call): void {
    global $observed;
    try {
        $value = $call();
        $outcome = is_scalar($value) ? $value : get_debug_type($value);
    } catch (Throwable $error) {
        $outcome = [$error::class, $error->getCode()];
        if (isset($error->issue)) {
            $outcome[] = $error->issue['code'];
            $outcome[] = $error->issue['path'];
        }
    }
    $observed[] = [$position, $outcome];
}

observe('parameter', fn() => (new ReflectionFunction($operation))->getParameters()[0]->getName());
observe('otherRoute', fn() => $operation(...[$other => null]));
observe('argument', fn() => $operation(42));
if ($example === 'intervals') {
    $good = new Interval(Integer::of(3), Integer::of(10));
    $bad = new Interval($good->hi, $good->lo);
    observe('width.reversed', fn() => width($bad));
    observe('width.checked', fn() => WidthInput::create($bad));
    observe('width.recovery', fn() => (string) width(...[$parameter => $good]));
} elseif ($example === 'callbacksubtypes') {
    $zero = Integer::zero();
    $one = Integer::one();
    $calls = 0;
    $reply = function (Integer $value) use (&$calls, $zero) { ++$calls; return $zero; };
    observe('call_host.fallback', fn() => call_host(with_recovery($reply, $zero)));
    observe('call_host.before', fn() => $calls);
    observe('call_host.result', fn() => call_host(with_recovery($reply, $one)));
    observe('call_host.after', fn() => $calls);
    $good = with_recovery(fn(Integer $value) => $value, $one);
    observe('call_host.recovery', fn() => (string) call_host(...[$parameter => $good]));
} else {
    $ticket = new_ticket(Integer::of(42), 'check');
    $kept = $ticket->retain();
    $view = $moved = null;
    try {
        $borrow = $example === 'borrow';
        if ($borrow) {
            $view = retain_ticket($ticket);
            observe('transfer_ticket.borrow', fn() => transfer_ticket($view));
        }
        $moved = $operation(...[$parameter => $ticket]);
        observe('ticket.identity', fn() => $borrow
            ? $moved->get()->sameIdentity($kept->get()) : $moved->sameIdentity($kept));
        observe('ticket.expired', fn() => $borrow ? $view->get() : serial($ticket));
        observe('ticket.retained', fn() => (string) serial($borrow ? $kept->get() : $kept));
    } finally {
        $view?->close();
        $moved?->close();
        $kept->close();
        $ticket->close();
    }
}
echo json_encode(['observed' => $observed], JSON_THROW_ON_ERROR);
