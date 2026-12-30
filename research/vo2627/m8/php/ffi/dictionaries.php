<?php

/**
 * An installed PHP caller for the dictionary operations of M5, through FFI.
 * Run it as `php -d extension=ffi dictionaries.php PACKAGE_ROOT`.
 *
 * `hash_trees`, `entry_trees` and `nested_trees` take pairs with unique keys
 * and return them in canonical order, by Unicode scalar value. `entries` and
 * `nested` are the unselected copies: they keep order and repeated keys.
 * `bad_entries` and `bad_nested` produce a duplicate inside Lean and must be
 * refused on the way out.
 *
 * The second half is about PHP itself. A PHP array turns the key "10" into
 * the int 10, so this client never returns a dictionary as a PHP map. The
 * checks show what a caller who builds one must do to keep every key exact.
 */

declare(strict_types=1);

require __DIR__ . '/Vo.php';
require __DIR__ . '/Check.php';

use Vo\Check;
use Vo\Copies;
use Vo\Package;

$copies = new Copies(new Package($argv[1]));
Check::$recover = static function () use ($copies): void {
    Check::same($copies->call('hash_trees', ['pairs' => []]), ['pairs' => []], 'a valid call works after a refusal');
    Check::same($copies->live(), 0, 'nothing is live after a refusal');
};
$leaf = static fn(int|string $n): array => ['kind' => 'leaf', 'n' => $n];
$nestedLeaf = static fn(int|string $n): array => ['kind' => 'leaf', 'n' => $n];
$nestedBranch = static fn(array $pairs): array => ['kind' => 'branch', 'children' => ['pairs' => $pairs]];

// Keys that PHP, JavaScript or a careless host would confuse.
$keys = [
    '', "\0", '0', '00', '007', '10', '2', '-0', '-1', '1e3', '1.0', ' 1', '9223372036854775807',
    '9223372036854775808', '__proto__', 'constructor', "\u{e9}", "e\u{301}", "\u{E000}", "\u{10000}", 'true', 'null',
];
$canonical = $keys;
\sort($canonical, SORT_STRING);
Check::same(\count(\array_unique($keys)), \count($keys), 'the test keys are distinct');
Check::that($canonical !== $keys, 'the test keys are not given in canonical order');
$big = '18446744073709551616';
$pairsOf = static fn(array $order): array => \array_map(
    static fn(string $key): array => [$key, ['kind' => 'children', 'xs' => [$leaf(\strlen($key)), $leaf($big)]]],
    $order
);
$expected = ['pairs' => $pairsOf($canonical)];

foreach (['hash_trees', 'entry_trees'] as $operation) {
    // Any input order gives the canonical order, with each value still under its key.
    foreach ([$keys, \array_reverse($keys), $canonical, \array_merge(\array_slice($keys, 7), \array_slice($keys, 0, 7))] as $order) {
        Check::same($copies->call($operation, ['pairs' => $pairsOf($order)]), $expected, "$operation returns canonical order");
    }
    Check::same($copies->call($operation, ['pairs' => []]), ['pairs' => []], "$operation copies an empty dictionary");
    Check::same($copies->call($operation, ['pairs' => [['only', $leaf(1)]]]), ['pairs' => [['only', $leaf(1)]]], "$operation copies one pair");
    Check::same($copies->live(), 0, "$operation leaves nothing live");
    // A repeated key is refused by Lean. Keys that only look alike are different keys.
    foreach ([['a', 'a'], ['10', '2', '10'], ['', ''], ["\0", "\0"], ["\u{e9}", 'x', "\u{e9}"]] as $repeated) {
        Check::refused("$operation with a repeated key", static fn() => $copies->call($operation, ['pairs' => $pairsOf($repeated)]), 4);
    }
    foreach ([['10', '010'], ['1', '1.0'], ["\u{e9}", "e\u{301}"], ['a', 'A'], ['0', '-0']] as $distinct) {
        Check::same(\count($copies->call($operation, ['pairs' => $pairsOf($distinct)])['pairs']), 2, "$operation keeps keys that only look alike");
    }
    // A key is text. PHP refuses anything else before Lean is asked.
    foreach ([10, 1.5, true, null, ['k']] as $bad) {
        Check::refused("$operation with a key of type " . \gettype($bad), static fn() => $copies->call($operation, ['pairs' => [[$bad, $leaf(1)]]]), 'php');
    }
    Check::refused("$operation with a key that is not UTF-8", static fn() => $copies->call($operation, ['pairs' => [["\xed\xa0\x80", $leaf(1)]]]), 'php');
    // An allocation failure during the copy leaves nothing behind.
    $copies->failAfter(1);
    Check::refused("$operation with a failed allocation", static function () use ($copies, $operation, $pairsOf, $keys): void {
        try {
            $copies->call($operation, ['pairs' => $pairsOf($keys)]);
        } finally {
            $copies->failAfter(PHP_INT_MAX);
        }
    }, 3);
}

// The unselected copy keeps what it was given, repeated keys and all.
$plain = ['pairs' => $pairsOf(['10', '2', '10', '', '2'])];
Check::same($copies->call('entries', $plain), $plain, 'entries keeps order and repeated keys');

// Nested dictionaries are canonical at every branch.
$inner = static fn(array $order): array => $nestedBranch(\array_map(static fn(string $key): array => [$key, $nestedLeaf(\strlen($key))], $order));
$nested = $nestedBranch([['b', $inner(['2', '10', ''])], ['a', $nestedLeaf($big)], ['c', $inner(\array_reverse($keys))]]);
$nestedExpected = $nestedBranch([['a', $nestedLeaf($big)], ['b', $inner(['', '10', '2'])], ['c', $inner($canonical)]]);
Check::same($copies->call('nested_trees', $nested), $nestedExpected, 'nested_trees returns canonical order at every branch');
Check::same($copies->call('nested', $nested), $nested, 'nested keeps the order it was given');
Check::same($copies->call('nested_trees', $nestedLeaf(7)), $nestedLeaf(7), 'nested_trees copies a leaf');
Check::refused('nested_trees with a repeated key at the root', static fn() => $copies->call('nested_trees', $nestedBranch([['a', $nestedLeaf(1)], ['a', $nestedLeaf(2)]])), 4);
Check::refused('nested_trees with a repeated key in a branch', static fn() => $copies->call('nested_trees', $nestedBranch([['a', $inner(['k', 'k'])]])), 4);
Check::same($copies->call('nested', $nestedBranch([['a', $inner(['k', 'k'])]])), $nestedBranch([['a', $inner(['k', 'k'])]]), 'nested accepts the same repeated key');
// Lean builds these two results with a duplicate. The package must not hand them out.
Check::refused('bad_entries', static fn() => $copies->call('bad_entries', ['pairs' => $pairsOf(['a', 'b'])]), 4);
Check::refused('bad_nested', static fn() => $copies->call('bad_nested', $nested), 4);

// What PHP does with these keys once a caller puts them in a map.
$result = $copies->call('entry_trees', ['pairs' => $pairsOf($keys)]);
$map = [];
foreach ($result['pairs'] as [$key, $tree]) {
    Check::that(\is_string($key), 'the client hands every key back as a string');
    $map[$key] = $tree;
}
Check::same(\count($map), \count($keys), 'no two test keys collide in a PHP map');
$becameInt = \array_values(\array_filter(\array_keys($map), 'is_int'));
Check::same($becameInt, [-1, 0, 10, 2, PHP_INT_MAX], 'PHP turned exactly the canonical integer keys into ints');
Check::same(\array_map('strval', \array_keys($map)), $canonical, 'casting each key back to a string restores every key and the order');
Check::that(isset($map['10'], $map[10]) && $map['10'] === $map[10], '"10" and 10 are one slot of a PHP map');
Check::that(!isset($map['010']) && isset($map['007'], $map['00'], $map['-0'], $map['9223372036854775808']), 'keys that are not canonical integers stay strings');
// array_merge renumbers int keys, so it silently renames five dictionary keys.
Check::that(\array_map('strval', \array_keys(\array_merge($map, []))) !== $canonical, 'array_merge loses the integer keys');
Check::same(\array_map('strval', \array_keys($map + [])), $canonical, 'the + operator keeps them');
// Sorting by key needs SORT_STRING to give the canonical order back.
$sorted = $map;
\ksort($sorted, SORT_STRING);
Check::same(\array_map('strval', \array_keys($sorted)), $canonical, 'ksort with SORT_STRING gives the canonical order');
$default = $map;
\ksort($default);
Check::that(\array_map('strval', \array_keys($default)) !== $canonical, 'ksort without it does not');
// Sending the map back needs the same cast, or five keys arrive as ints and are refused.
$back = [];
foreach ($map as $key => $tree) {
    $back[] = [$key, $tree];
}
Check::refused('pairs rebuilt from a PHP map without a cast', static fn() => $copies->call('entry_trees', ['pairs' => $back]), 'php');
$cast = \array_map(static fn(array $pair): array => [(string) $pair[0], $pair[1]], $back);
Check::same($copies->call('entry_trees', ['pairs' => $cast]), $expected, 'pairs rebuilt with a cast round-trip exactly');

$typed = static fn(string $key): string => $key;
try {
    $coercion = $typed(10) === '10' ? 'coerced' : 'changed';
} catch (\TypeError) {
    $coercion = 'refused';
}
Check::same($copies->live(), 0, 'nothing is live at the end');
Check::report('dictionaries', ['typedCallerWithInt' => $coercion, 'keys' => \count($keys), 'keysPhpMadeInt' => \count($becameInt), 'live' => $copies->live()]);
