<?php
declare(strict_types=0);
require 'vendor/autoload.php';

use Brick\Math\BigInteger as N;
use LeanCallbacksubtypes\{Some, Ok, LeanBridgeError};
use LeanCallbacksubtypes\Checked\{CallHostInput, CallHostContainerInput, MakeMixedClosureInput, MakeContainerClosureInput};
use function LeanCallbacksubtypes\{call_host, with_recovery};

function check(bool $ok, string $what): void {
    if (!$ok) throw new RuntimeException($what);
}
function fails(string $class, callable $run): Throwable {
    try { $run(); } catch (Throwable $error) {
        if ($error instanceof $class) return $error;
        throw $error;
    }
    throw new RuntimeException("Expected $class");
}
function issue(Throwable $error, string $code, int $argument, array $path): array {
    $expected = ['status'=>1, 'kind'=>'validation', 'code'=>'validation.'.$code,
        'argument'=>$argument, 'path'=>$path, 'parameters'=>[]];
    check($error instanceof LeanBridgeError && $error->getCode() === 1 && $error->issue === $expected, $code);
    return $error->issue;
}

$parameter = $argv[1] === 'reviewed' ? 'handler' : 'callback';
$doc = (new ReflectionFunction('LeanCallbacksubtypes\call_host'))->getDocComment();
check(str_contains($doc, 'WithRecovery<callable(\Brick\Math\BigInteger): \Brick\Math\BigInteger, \Brick\Math\BigInteger> $' . $parameter), 'Callback signature');
$zero = N::zero();
$one = N::one();
$calls = 0;
$reject = function (N $value) use (&$calls, $zero) { ++$calls; return $zero; };
$bad = with_recovery($reject, $zero);
$issues = [];
issue(CallHostInput::tryCreate($reject), 'callback.recovery', 0, ['recovery']);
$issues[] = issue(CallHostInput::tryCreate(...[$parameter => $bad]), 'callback.recovery', 0, ['recovery']);
issue(fails(LeanBridgeError::class, fn() => call_host($bad)), 'callback.recovery', 0, ['recovery']);
$pending = CallHostInput::create(...[$parameter => with_recovery($reject, $one)]);
check($calls === 0, 'Validation ran the callback');
$issues[] = issue(fails(LeanBridgeError::class, fn() => $pending->run()), 'callback.result', 0, ['result']);
check($calls === 1, 'Reply validation repeated the callback');
$sentinel = new RuntimeException('application');
$throws = CallHostInput::create(with_recovery(fn() => throw $sentinel, $one));
check(fails(RuntimeException::class, fn() => $throws->run()) === $sentinel, 'Lost exception identity');
fails(TypeError::class, fn() => CallHostInput::tryCreate(with_recovery($reject, '1')));
fails(ArgumentCountError::class, fn() => CallHostInput::tryCreate($bad, $bad));
fails(LogicException::class, fn() => serialize($pending));
$ok = with_recovery(fn(N $value) => $value, $one);
check(call_host(...[$parameter => $ok])->isEqualTo(1), 'Ordinary call');
check(CallHostInput::create($ok)->run()->isEqualTo(1), 'Checked call');

$mixed = MakeMixedClosureInput::create($zero)->run();
$list = MakeContainerClosureInput::create($zero)->run();
try {
    $issues[] = issue(fails(LeanBridgeError::class, fn() => $mixed($one, $zero)), 'closure.argument', 1, []);
    check($mixed($zero, $one)->isEqualTo(1), 'Mixed recovery');
    $issues[] = issue(fails(LeanBridgeError::class, fn() => $list([null, new Some($zero)])),
        'closure.argument', 0, [1, 'value']);
    check($list([null, new Some($one)]) === null, 'Nested recovery');
    $inside = with_recovery(fn(N $value) => $mixed($zero, $value), $one);
    check(CallHostInput::create($inside)->run()->isEqualTo(1), 'Reentrant call');
} finally {
    $mixed->close();
    $list->close();
}
fails(LogicException::class, fn() => $mixed($zero, $one));
$invalid = new Ok(new Some($zero));
issue(CallHostContainerInput::tryCreate(with_recovery(fn() => $invalid, $invalid)), 'callback.recovery', 0, ['recovery']);
$valid = new Ok(null);
check(CallHostContainerInput::create(with_recovery(fn() => $valid, $valid))->run() == $valid, 'Nested callback recovery');
echo json_encode(['php'=>PHP_VERSION, 'parameter'=>$parameter, 'issues'=>$issues, 'calls'=>$calls], JSON_THROW_ON_ERROR);
