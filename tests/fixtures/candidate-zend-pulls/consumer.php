<?php
declare(strict_types=1);
use Brick\Math\BigInteger;
use LeanLedger\{CheckedError, CheckedStepError, Err, IOError, Ok};
use function LeanLedger\{checked, counts, replies, sequence, units};
require_once '/vendor/lean-bridge/ledger/bootstrap.php';

function expect(bool $value): void {
    if (!$value) throw new RuntimeException('Failed iterator contract on line '.debug_backtrace()[0]['line']);
}
$n = fn(int $i) => BigInteger::of($i);
$cursor = sequence($n(2));
expect($cursor instanceof IteratorAggregate && (string)counts() === '0');
$trace['sequence'] = array_map('strval', iterator_to_array($cursor));
$trace['exhausted'] = iterator_to_array($cursor);
expect($trace['sequence'] === ['0', '1'] && $trace['exhausted'] === []);
foreach (sequence($n(4)) as $value) { expect((string)$value === '0'); break; }
$trace['afterBreak'] = (string)counts();
try { checked($n(0)); throw new Exception('missing open failure'); }
catch (CheckedError $e) { $trace['openError'] = [$e->declaration, $e->payload]; }
try {
    foreach (checked($n(1)) as $value) expect((string)$value === '0');
    throw new Exception('missing step failure');
} catch (CheckedStepError $e) { $trace['stepError'] = [$e->declaration, $e->payload]; }
$seen = [];
try {
    foreach (units($n(1)) as $value) $seen[] = $value;
    throw new Exception('missing IO failure');
} catch (IOError $e) { $trace['unit'] = [$seen, $e->declaration, $e->payload]; }
$values = iterator_to_array(replies($n(2)));
expect(count($values) === 2 && $values[0] instanceof Err && $values[1] instanceof Ok);
$trace['nestedResult'] = [$values[0]->value, (string)$values[1]->value];
$cause = new Exception('caller');
try { foreach (sequence($n(3)) as $value) throw $cause; }
catch (Throwable $e) { expect($e === $cause); }
$unused = sequence($n(0));
$unused->close();
$afterClose = (string)counts();
$unused->close();
$trace['closeTwice'] = [$afterClose, (string)counts()];
// Leave exactly one ordinary public cursor live for PHP request shutdown.
$GLOBALS['atShutdown'] = sequence($n(1));
echo json_encode($trace, JSON_THROW_ON_ERROR);
