<?php

/**
 * An installed PHP caller for the 26 copy operations of M4, through FFI.
 * Run it as `php -d extension=ffi copies.php PACKAGE_ROOT`.
 *
 * It knows the Lean definitions: every operation returns its argument,
 * except that `ordered`, `repeated` and `twice` return both arguments,
 * `swap_aliases` returns its second, and `result_only n` builds a checked
 * record with item and count n when n is positive.
 *
 * The harness runs this file twice: as written, and with the declare line
 * below removed. The two runs must print the same counts.
 */

declare(strict_types=1);

require __DIR__ . '/Vo.php';
require __DIR__ . '/Check.php';

use Vo\Check;
use Vo\Copies;
use Vo\Package;

$copies = new Copies(new Package($argv[1]));
$used = [];
$call = static function (string $operation, mixed ...$arguments) use ($copies, &$used): mixed {
    $used[$operation] = true;
    return $copies->call($operation, ...$arguments);
};
// After every refusal the next ordinary call must still work and leave nothing live.
Check::$recover = static function () use ($copies): void {
    Check::same($copies->call('bare', ['item' => Check::$rejected + 7]), ['item' => Check::$rejected + 7], 'a valid call works after a refusal');
    Check::same($copies->live(), 0, 'nothing is live after a refusal');
};
// An operation that returns its argument: the same value comes back, twice.
$echo = static function (string $operation, mixed $value) use ($call, $copies): void {
    Check::same($call($operation, $value), $value, "$operation returns the value it was given");
    Check::same($call($operation, $value), $value, "$operation returns it again");
    Check::same($copies->live(), 0, "$operation leaves nothing live");
};

$none = ['tag' => 'none'];
$some = static fn(mixed $value): array => ['tag' => 'some', 'value' => $value];
$leaf = static fn(int|string $n): array => ['kind' => 'leaf', 'n' => $n];
$branch = static fn(array ...$trees): array => ['kind' => 'children', 'xs' => $trees];
$tip = static fn(int|string $n): array => ['kind' => 'tip', 'n' => $n];
$node = static fn(array ...$items): array => ['kind' => 'node', 'children' => ['items' => $items]];
$nestedBranch = static fn(array ...$pairs): array => ['kind' => 'branch', 'children' => ['pairs' => $pairs]];
$power = static function (int $bits): string {
    $value = '1';
    for ($bit = 0; $bit < $bits; ++$bit) {
        $carry = 0;
        for ($index = \strlen($value) - 1; $index >= 0; --$index) {
            $digit = (int) $value[$index] * 2 + $carry;
            $value[$index] = (string) ($digit % 10);
            $carry = \intdiv($digit, 10);
        }
        if ($carry) {
            $value = '1' . $value;
        }
    }
    return $value;
};
$mersenne521 = '6864797660130609714981900799081393217269435300143305409394463459185543183397656052122559640661454554977296311391480858037121987999716643812574028291115057151';

// Exact integers. An int stays an int up to PHP_INT_MAX. Above it the value
// is a canonical decimal string, and nothing passes through a float.
Check::same(PHP_INT_MAX, 9223372036854775807, 'this PHP has 64-bit ints');
$numbers = [
    [0, 0], [1, 1], [2147483647, 2147483647], [2147483648, 2147483648], [4294967295, 4294967295],
    [4294967296, 4294967296], [9007199254740993, 9007199254740993], [PHP_INT_MAX, PHP_INT_MAX],
    ['9223372036854775808', '9223372036854775808'], ['18446744073709551615', '18446744073709551615'],
    ['18446744073709551616', '18446744073709551616'], [$power(128), '340282366920938463463374607431768211456'],
    [$mersenne521, $mersenne521],
    // A small number written as a string comes back as an int.
    ['5', 5], ['9223372036854775807', PHP_INT_MAX], ['0', 0],
];
foreach ($numbers as [$given, $expected]) {
    Check::same($call('bare', ['item' => $given]), ['item' => $expected], 'bare copies ' . \var_export($given, true) . ' exactly');
}
Check::same($power(521) === \bcadd_free($mersenne521), true, 'the decimal helper agrees with 2^521');
foreach ([-1, PHP_INT_MIN, 1.0, 1e3, 0.5, NAN, '01', '+1', '-0', '-1', ' 1', '1 ', "1\n", '1.0', '1e3', '0x10', '', '١', true, false, null, [], [1]] as $bad) {
    $before = $copies->calls;
    Check::refused('bare with ' . \var_export($bad, true), static fn() => $copies->call('bare', ['item' => $bad]), 'php');
    Check::same($copies->calls, $before + 1, 'a number refused in PHP reaches no native call but the recovery');
}

// Text. PHP strings are bytes, so the caller must hand over valid UTF-8.
$texts = [
    '', 'a', "\0", "a\0b", "\u{e9}", "e\u{301}", "\u{1F30D}", "\u{FEFF}x", "line\nbreak\r\n", "tab\there",
    \str_repeat("\u{10FFFF}", 3), \str_repeat('x', 65536), '10', '1e3', ' padded ',
];
foreach ($texts as $text) {
    $echo('standard', ['item' => $text]);
}
foreach (["\xff", "\xc0\xaf", "\xed\xa0\x80", "\xf4\x90\x80\x80", "a\xe2\x82", 7, 1.5, true, null, ['a'], new \stdClass()] as $bad) {
    Check::refused('standard with ' . \bin2hex(\is_string($bad) ? $bad : \gettype($bad)), static fn() => $copies->call('standard', ['item' => $bad]), 'php');
}

// Records, aliases and the phantom record.
foreach (['bare', 'first', 'second', 'width3', 'width4'] as $operation) {
    $echo($operation, ['item' => $mersenne521]);
    $echo($operation, ['item' => 0]);
}
$echo('nested_box', ['item' => ['item' => 9007199254740993]]);
$echo('phantom', ['count' => '18446744073709551616']);
Check::same($call('ordered', [5, "x\0"], ['y', '18446744073709551616']), [[5, "x\0"], ['y', '18446744073709551616']], 'ordered returns both pairs in order');
Check::same($call('repeated', ['item' => 1], ['item' => 2]), [['item' => 1], ['item' => 2]], 'repeated returns both arguments');
Check::same($call('repeated', ['item' => 3], ['item' => 3]), [['item' => 3], ['item' => 3]], 'repeated keeps equal arguments apart');
Check::same(
    $call('swap_aliases', [['item' => 1], ['item' => 2]], [['item' => 3], ['item' => 4]]),
    [['item' => 3], ['item' => 4]],
    'swap_aliases returns its second argument'
);
// Fields may come in any order. The result uses the declared order.
Check::same($call('checked', ['count' => 2, 'item' => 9]), ['item' => 9, 'count' => 2], 'a record accepts its fields in any order');

// Checked records: Lean refuses a zero count at either input.
$echo('checked', ['item' => $mersenne521, 'count' => 1]);
Check::same($call('twice', ['item' => 1, 'count' => 2], ['item' => 3, 'count' => 4]), [['item' => 1, 'count' => 2], ['item' => 3, 'count' => 4]], 'twice returns both records');
Check::same($call('result_only', 3), $some(['item' => 3, 'count' => 3]), 'result_only builds a record from a positive number');
Check::same($call('result_only', $mersenne521), $some(['item' => $mersenne521, 'count' => $mersenne521]), 'result_only copies a large number twice');
Check::same($call('result_only', 0), $none, 'result_only gives none for zero');
Check::refused('checked with a zero count', static fn() => $copies->call('checked', ['item' => 1, 'count' => 0]), 4);
Check::refused('twice with a zero count first', static fn() => $copies->call('twice', ['item' => 1, 'count' => 0], ['item' => 1, 'count' => 1]), 4);
Check::refused('twice with a zero count second', static fn() => $copies->call('twice', ['item' => 1, 'count' => 1], ['item' => 1, 'count' => '0']), 4);

// Recursive values.
$tree = $branch($leaf(1), $branch(), $branch($leaf($mersenne521), $leaf(0)));
$echo('tree', $tree);
$echo('tree', $leaf(0));
$echo('box', ['item' => $tree]);
$echo('outline', $node($tip(1), $node(), $node($tip('18446744073709551616'))));
// Plain entries keep their order and may repeat a key, including numeric text.
$pairs = [['10', $leaf(1)], ['2', $tree], ['10', $leaf(3)], ['', $leaf(4)], ["\0", $leaf(5)], ['010', $leaf(6)], ['1e1', $leaf(7)]];
$echo('entries', ['pairs' => $pairs]);
$echo('entries', ['pairs' => []]);
$echo('nested', $nestedBranch(['b', $nestedBranch(['k', ['kind' => 'leaf', 'n' => 1]])], ['a', ['kind' => 'leaf', 'n' => 2]], ['b', ['kind' => 'leaf', 'n' => 3]]));
$chain = static function (int $links, mixed $item) use ($none, $some): array {
    $value = ['item' => $item, 'tail' => $none];
    for ($link = 0; $link < $links; ++$link) {
        $value = ['item' => $item, 'tail' => $some($value)];
    }
    return $value;
};
foreach ([0, 1, 5, 16] as $links) {
    $echo('nat_chain', $chain($links, $mersenne521));
    $echo('direct_chain', $chain($links, $links));
    $echo('text_chain', $chain($links, "\u{1F30D}\0"));
}
$echo('both', ['next' => $some(['next' => $some(['next' => $none])])]);
$echo('left', ['value' => 7, 'next' => $some(['next' => $some(['value' => 8, 'next' => $none])])]);
$echo('right', ['next' => $some(['value' => 9, 'next' => $some(['next' => $none])])]);
$echo('inherited', ['to_parent' => ['payload' => 1], 'next' => $some(['to_parent' => ['payload' => $mersenne521], 'next' => $none])]);

// Malformed values are refused in PHP, before any native call.
$malformed = [
    'a record given as a string' => ['bare', 'x'],
    'a record given as an object' => ['bare', new \ArrayObject(['item' => 1])],
    'a record with a missing field' => ['checked', ['item' => 1]],
    'a record with an extra field' => ['bare', ['item' => 1, 'more' => 2]],
    'a record with a misspelled field' => ['bare', ['Item' => 1]],
    'a record given as a list' => ['bare', [1]],
    'a record with an int key' => ['checked', ['item' => 1, 0 => 2]],
    'a variant without a kind' => ['tree', ['n' => 1]],
    'a variant with an unknown kind' => ['tree', ['kind' => 'twig', 'n' => 1]],
    'a variant with a numeric kind' => ['tree', ['kind' => 0, 'n' => 1]],
    'a variant with the other case\'s field' => ['tree', ['kind' => 'leaf', 'xs' => []]],
    'a variant with both fields' => ['tree', ['kind' => 'leaf', 'n' => 1, 'xs' => []]],
    'an array given as a map' => ['tree', ['kind' => 'children', 'xs' => ['a' => $leaf(1)]]],
    'an array with a gap' => ['tree', ['kind' => 'children', 'xs' => [1 => $leaf(1)]]],
    'an array given as a number' => ['tree', ['kind' => 'children', 'xs' => 3]],
    'an option given as null' => ['nat_chain', ['item' => 1, 'tail' => null]],
    'an option without a tag' => ['nat_chain', ['item' => 1, 'tail' => []]],
    'an option with an unknown tag' => ['nat_chain', ['item' => 1, 'tail' => ['tag' => 'maybe']]],
    'a present option without a value' => ['nat_chain', ['item' => 1, 'tail' => ['tag' => 'some']]],
    'an absent option with a value' => ['nat_chain', ['item' => 1, 'tail' => ['tag' => 'none', 'value' => 1]]],
    'a pair with one item' => ['entries', ['pairs' => [['k']]]],
    'a pair with three items' => ['entries', ['pairs' => [['k', $leaf(1), 2]]]],
    'a pair given as a map' => ['entries', ['pairs' => [['key' => 'k', 'value' => $leaf(1)]]]],
    'a numeric key in a pair' => ['entries', ['pairs' => [[10, $leaf(1)]]]],
    'a deep malformed leaf' => ['box', ['item' => $branch($branch($leaf(-1)))]],
];
foreach ($malformed as $label => [$operation, $value]) {
    $before = $copies->calls;
    Check::refused($label, static fn() => $copies->call($operation, $value), 'php');
    Check::same($copies->calls, $before + 1, "$label reaches no native call but the recovery");
}
Check::refused('an unknown operation', static fn() => $copies->call('no_such', 1), 'php');
Check::refused('an operation name that is not a string', static fn() => $copies->call(7, 1), 'php');
Check::refused('too few arguments', static fn() => $copies->call('ordered', [1, 'x']), 'php');
Check::refused('too many arguments', static fn() => $copies->call('bare', ['item' => 1], ['item' => 2]), 'php');
// A PHP array can contain itself only through a reference. It is refused, not followed forever.
$loop = ['item' => 1, 'tail' => ['tag' => 'some', 'value' => null]];
$loop['tail']['value'] = &$loop;
Check::refused('a value that contains itself', static fn() => $copies->call('nat_chain', $loop), 'php');
unset($loop);

// The depth limit is the package's, found here by search.
$path = static function (int $steps, callable $step, array $end): array {
    for ($value = $end; $steps > 0; --$steps) {
        $value = $step($value);
    }
    return $value;
};
$deep = [
    'tree' => static fn(int $steps): array => $path($steps, static fn(array $v): array => $branch($v), $leaf(7)),
    'box' => static fn(int $steps): array => ['item' => $path($steps, static fn(array $v): array => $branch($v), $leaf(7))],
    'entries' => static fn(int $steps): array => ['pairs' => [['k', $path($steps, static fn(array $v): array => $branch($v), $leaf(7))]]],
    'outline' => static fn(int $steps): array => $path($steps, static fn(array $v): array => $node($v), $tip(7)),
    'nested' => static fn(int $steps): array => $path($steps, static fn(array $v): array => $nestedBranch(['k', $v]), ['kind' => 'leaf', 'n' => 7]),
    'nat_chain' => static fn(int $steps): array => $chain($steps, 7),
    'text_chain' => static fn(int $steps): array => $chain($steps, 'k'),
    'both' => static fn(int $steps): array => $path($steps, static fn(array $v): array => ['next' => $some($v)], ['next' => $none]),
    'inherited' => static fn(int $steps): array => $path(
        $steps,
        static fn(array $v): array => ['to_parent' => ['payload' => 7], 'next' => $some($v)],
        ['to_parent' => ['payload' => 7], 'next' => $none]
    ),
];
$depth = [];
foreach ($deep as $operation => $build) {
    $accepts = static function (int $steps) use ($copies, $operation, $build): bool {
        try {
            return $copies->call($operation, $build($steps)) === $build($steps);
        } catch (\Vo\Refused) {
            return false;
        }
    };
    $most = Check::largest($accepts, 4096);
    $depth[$operation] = $most;
    Check::refused("$operation one step deeper", static fn() => $copies->call($operation, $build($most + 1)), 2);
    Check::that($accepts($most), "$operation copies its deepest value after a refusal");
    // Far past the limit the PHP layer stops walking before the package is asked.
    Check::refused("$operation at 5,000 steps", static fn() => $copies->call($operation, $build(5000)), 'php');
}

// Width and size: the lines the C and Node callers found.
$wide = static fn(int $count): array => ['kind' => 'children', 'xs' => \array_fill(0, $count, $leaf(7))];
Check::same(\count($call('tree', $wide(65535))['xs']), 65535, 'tree copies 65,535 leaves');
Check::refused('tree with 65,536 leaves', static fn() => $copies->call('tree', $wide(65536)), 2);
Check::same(\strlen($call('standard', ['item' => \str_repeat('x', 8388536)])['item']), 8388536, 'standard copies a text of 8,388,536 bytes');
Check::refused('a text one byte longer', static fn() => $copies->call('standard', ['item' => \str_repeat('x', 8388537)]), 2);

// A failed allocation leaves nothing behind. The tree below needs four.
$small = $branch($leaf(1), $leaf($mersenne521));
$requests = 0;
for (;; ++$requests) {
    Check::that($requests < 64, 'the allocation sweep ends');
    $copies->failAfter($requests);
    try {
        $result = $copies->call('tree', $small);
        $copies->failAfter(PHP_INT_MAX);
        Check::same($result, $small, 'the tree is copied once no allocation fails');
        break;
    } catch (\Vo\Refused $refusal) {
        $copies->failAfter(PHP_INT_MAX);
        Check::same($refusal->status, 3, 'a failed allocation is reported as one');
        Check::same($copies->live(), 0, 'a failed allocation leaves nothing live');
        ++Check::$rejected;
        ++Check::$layers['native'];
        (Check::$recover)();
    }
}

// A caller whose own function declares `string` sees PHP's two typing modes.
// The client above declares `mixed` everywhere, so it behaves alike in both.
$typed = static fn(string $key): string => $key;
try {
    $coercion = $typed(10) === '10' ? 'coerced' : 'changed';
} catch (\TypeError) {
    $coercion = 'refused';
}

$operations = \array_slice($copies->operations(), 0, 26);
\sort($operations);
$called = \array_keys($used);
\sort($called);
Check::same($called, $operations, 'all 26 copy operations were called');
Check::same($copies->live(), 0, 'nothing is live at the end');
Check::report('copies', ['typedCallerWithInt' => $coercion, 'operations' => \count($called), 'depth' => $depth, 'allocations' => $requests, 'live' => $copies->live()]);

/** 2^521 - 1 plus one, as text, without any numeric extension. */
function bcadd_free(string $value): string
{
    for ($index = \strlen($value) - 1; $index >= 0; --$index) {
        if ($value[$index] !== '9') {
            $value[$index] = (string) ((int) $value[$index] + 1);
            return $value;
        }
        $value[$index] = '0';
    }
    return '1' . $value;
}
