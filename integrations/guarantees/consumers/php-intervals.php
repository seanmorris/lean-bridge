<?php
declare(strict_types=0);
require 'vendor/autoload.php';

use Brick\Math\BigInteger as N;
use LeanIntervals\{Interval, LeanBridgeError};
use LeanIntervals\Checked\{WidthInput, WidthsInput};
use function LeanIntervals\{width, widths};

function check(bool $ok, string $message): void {
    if (!$ok) throw new RuntimeException($message);
}
function fails(string $class, callable $call): Throwable {
    try { $call(); }
    catch (Throwable $e) {
        if ($e instanceof $class) return $e;
        throw $e;
    }
    throw new RuntimeException("Expected $class");
}

$parameter = $argv[1] === 'reviewed' ? 'interval' : 'value';
$fn = new ReflectionFunction('LeanIntervals\width');
$doc = $fn->getDocComment();
check($fn->getParameters()[0]->getName() === $parameter, 'Public name');
foreach (['ordered', 'accepts', 'keeps'] as $claim) {
    check(str_contains($doc, 'Building $' . $parameter . ' with Intervals.make — Intervals.' . $claim), $claim);
}
check(str_contains($doc, 'Calling width — Intervals.distance'), 'Operation claim');
check(str_contains((new ReflectionMethod(WidthsInput::class, 'create'))->getDocComment(),
    'list<list<\LeanIntervals\Interval>> $rows'), 'Nested input help');

$good = new Interval(hi: N::of(10), lo: N::of(3));
$point = new Interval(N::of(3), N::of(3));
$bad = new Interval(N::of(10), N::of(3));
$args = [$parameter => $good];
check(width(...$args)->isEqualTo(7), 'Named ordinary call');
$single = WidthInput::create(...$args);
$entry = $good;
$rows = [[], [$point, $point, &$entry]];
$batch = WidthsInput::tryCreate(rows: $rows);
check($batch instanceof WidthsInput, 'Accepted rows');
$entry = $bad;
$issue = ['status' => 1, 'kind' => 'validation', 'code' => 'interval.reversed',
    'argument' => 0, 'path' => ['hi'], 'parameters' => []];
$nested = array_replace($issue, ['path' => [1, 2, 'hi']]);
foreach ([
    [fn() => width($bad), $issue], [fn() => WidthInput::create($bad), $issue],
    [fn() => widths($rows), $nested], [fn() => WidthsInput::create($rows), $nested],
] as [$call, $expected]) {
    $e = fails(LeanBridgeError::class, $call);
    check($e->getCode() === 1 && $e->issue === $expected, 'Rejection details');
    check(width($point)->isZero(), 'Recovery after rejection');
}
check(WidthInput::tryCreate($bad)->issue === $issue, 'Single input');
check(WidthsInput::tryCreate($rows)->issue === $nested, 'Nested input');
$rows = [];
check($single->run()->isEqualTo(7), 'Reusable input');
check($batch->run() == [[], [N::zero(), N::zero(), N::of(7)]], 'Snapshot');

fails(TypeError::class, fn() => WidthInput::tryCreate($batch));
fails(TypeError::class, fn() => new Interval('3', N::of(10)));
fails(ValueError::class, fn() => new Interval(N::of(-1), N::of(10)));
fails(Error::class, fn() => clone $single);
fails(LogicException::class, fn() => serialize($single));
$forged = (new ReflectionClass(WidthInput::class))->newInstanceWithoutConstructor();
fails(LogicException::class, fn() => $forged->run());
check(WidthInput::create($point)->run()->isZero(), 'Equal endpoints');
check($single->run()->isEqualTo(7), 'Recovery after invalid calls');
echo json_encode(['php' => PHP_VERSION, 'parameter' => $parameter, 'issue' => $nested,
    'width' => (string) $single->run(), 'rows' => $batch->run()], JSON_THROW_ON_ERROR);
