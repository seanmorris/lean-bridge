<?php
declare(strict_types=0);
require 'vendor/autoload.php';

use Brick\Math\BigInteger;
use function LeanOnboardingSmall\{add, is_empty};

function check(bool $condition, string $message): void {
    if (!$condition) throw new RuntimeException($message);
}

$api = new ReflectionFunction('LeanOnboardingSmall\add');
$doc = $api->getDocComment();
check($api->getNumberOfParameters() === 2, 'Unexpected arity');
check($api->getReturnType()?->getName() === BigInteger::class, 'Return type');
check(str_contains($doc, 'Add two natural numbers.'), 'Missing Lean summary');
check(str_contains($doc, 'OnboardingSmall.add (OnboardingSmall.lean:3)'), 'Source');
foreach (['left', 'right'] as $index => $name) {
    $parameter = $api->getParameters()[$index];
    check($parameter->getName() === $name, $name);
    check($parameter->getType()?->getName() === BigInteger::class, $name);
    check(str_contains($doc, '@param \Brick\Math\BigInteger $' . $name), 'Missing PHPDoc');
    check(str_contains($doc, '$' . $name . ' must be a nonnegative integer.'), 'Nat');
}

$a = BigInteger::of(20);
$b = BigInteger::of(22);
check(add(right: $b, left: $a)->isEqualTo(42), 'Named call');
$rejections = [];
foreach ([
    [fn() => add(20, $b), TypeError::class, '($left)'],
    [fn() => add($a, '22'), TypeError::class, '($right)'],
    [fn() => add(BigInteger::of(-1), $b), ValueError::class, 'unsigned integer'],
    [fn() => is_empty(0), TypeError::class, 'UTF-8 string'],
] as [$call, $category, $reason]) {
    try {
        $call();
        throw new RuntimeException('Invalid input accepted');
    } catch (TypeError|ValueError $error) {
        check($error instanceof $category && str_contains($error->getMessage(), $reason), $reason);
        $rejections[] = [$category, $reason];
    }
    check(add($a, $b)->isEqualTo(42) && is_empty(value: ''), 'Recovery');
}
echo json_encode(['php' => PHP_VERSION, 'rejections' => $rejections, 'sum' => (string) add($a, $b)],
    JSON_THROW_ON_ERROR);
