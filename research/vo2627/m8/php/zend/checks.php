<?php

/**
 * Checks of the Zend extension over an installed package.
 * Run it as `php -d extension=/path/to/vozend.so checks.php`.
 *
 * The first part repeats through the extension the value rules the FFI
 * callers check: exact integers, canonical dictionary order, limits, and
 * View lifetime. The second part is what only an extension has. PHP checks
 * and converts scalar arguments against the declared types before the
 * extension runs, and what it does depends on the caller's strict_types.
 * The table at the end is recorded for both typing modes.
 */

declare(strict_types=1);

use VoZend\Context;
use VoZend\Refused;
use VoZend\View;

$checks = 0;
$refusedBy = ['zend' => 0, 'native' => 0];
$check = static function (bool $passed, string $label) use (&$checks): void {
    if (!$passed) {
        \fwrite(STDERR, 'check ' . ($checks + 1) . " failed: $label\n");
        exit(1);
    }
    ++$checks;
};
/** What a call did: its value, or the kind of error PHP or the package gave. */
$outcome = static function (callable $call): string {
    $notices = [];
    \set_error_handler(static function (int $level) use (&$notices): bool {
        $notices[] = [E_DEPRECATED => 'Deprecated', E_WARNING => 'Warning', E_NOTICE => 'Notice'][$level] ?? "level $level";
        return true;
    });
    try {
        $value = $call();
        $text = 'value ' . \json_encode($value instanceof View ? $value->snapshot() : $value);
    } catch (Refused $refusal) {
        $text = 'Refused ' . $refusal->getCode();
    } catch (\Throwable $error) {
        $text = \get_class($error);
    } finally {
        \restore_error_handler();
    }
    return $notices === [] ? $text : $text . ' with ' . \implode(', ', $notices);
};
/** The call must be refused: by the package with a status, or before it by PHP or the extension. */
$refused = static function (string $label, callable $call, int|string $expected) use ($outcome, $check, &$refusedBy): void {
    $seen = $outcome($call);
    $check($seen === (\is_int($expected) ? "Refused $expected" : $expected), "$label gave $seen");
    ++$refusedBy[\is_int($expected) ? 'native' : 'zend'];
    // After a refusal an ordinary call works and nothing is left in the package.
    $check(\vozend_checked(7, 1) === ['item' => 7, 'count' => 1] && \vozend_live() === 0, "$label left the package usable and empty");
};
$leaf = static fn(int|string $n): array => ['kind' => 'leaf', 'n' => $n];
$branch = static fn(array ...$trees): array => ['kind' => 'children', 'xs' => $trees];
$chain = static function (int $steps) use ($leaf, $branch): array {
    $tree = $leaf(7);
    for ($step = 0; $step < $steps; ++$step) {
        $tree = $branch($tree);
    }
    return $tree;
};
$big = '680564733841876926926749214863536422913';
$mersenne521 = '6864797660130609714981900799081393217269435300143305409394463459185543183397656052122559640661454554977296311391480858037121987999716643812574028291115057151';

$check(\extension_loaded('vozend'), 'the extension is loaded');
$identity = \vozend_identity();
$check(\preg_match('/^[0-9a-f]{64}$/', $identity['PROBE_ID']) === 1 && \preg_match('/^[0-9a-f]{64}$/', $identity['VO_COMPONENT']) === 1, 'the extension names the package it was built for');

// Exact integers. An int up to PHP_INT_MAX comes back as an int, a larger number as a decimal string.
foreach ([0, 1, 4294967295, 4294967296, 9007199254740993, PHP_INT_MAX] as $number) {
    $check(\vozend_checked($number, 1)['item'] === $number, "the int $number is exact");
    $check(\vozend_checked((string) $number, 1)['item'] === $number, "the decimal string $number comes back as an int");
}
foreach (['9223372036854775808', '18446744073709551615', '18446744073709551616', $big, $mersenne521] as $number) {
    $check(\vozend_checked($number, $number) === ['item' => $number, 'count' => $number], 'a number above PHP_INT_MAX is exact');
    $check(\vozend_checked_exact($number, 1)['item'] === $number, 'and through the exact variant');
}
foreach (['', '01', '+1', '-1', ' 1', '1 ', '1.0', '1e3', '0x10', "1\n"] as $text) {
    $refused('the number string ' . \json_encode($text), static fn() => \vozend_checked($text, 1), 'ValueError');
}
$refused('a negative int', static fn() => \vozend_checked(-1, 1), 'ValueError');
$refused('a zero count', static fn() => \vozend_checked(7, 0), 4);

// Trees: copied exactly, limited by the package, and checked by the extension before that.
$tree = $branch($leaf(3), $leaf($big), $branch(), $branch($leaf(0), $leaf(PHP_INT_MAX)));
$check(\vozend_tree($tree) === $tree, 'a tree is copied exactly');
$check(\vozend_tree($chain(63)) === $chain(63), 'a tree 63 steps deep is copied');
$refused('a tree 64 steps deep', static fn() => \vozend_tree($chain(64)), 2);
$refused('a tree 5,000 steps deep', static fn() => \vozend_tree($chain(5000)), 'ValueError');
$self = $branch();
$self['xs'][] = &$self;
$refused('a tree that contains itself', static fn() => \vozend_tree($self), 'ValueError');
unset($self);
$malformed = [
    'no kind' => ['n' => 7, 'm' => 7], 'an unknown kind' => ['kind' => 'twig', 'n' => 7], 'a leaf without n' => ['kind' => 'leaf', 'm' => 7],
    'an extra field' => ['kind' => 'leaf', 'n' => 7, 'm' => 7], 'children that are no list' => ['kind' => 'children', 'xs' => ['a' => $leaf(1)]],
    'children that are no array' => ['kind' => 'children', 'xs' => 7], 'an empty array' => [],
];
foreach ($malformed as $label => $value) {
    $refused("a tree with $label", static fn() => \vozend_tree($value), 'ValueError');
}
$refused('a child that is an int', static fn() => \vozend_tree(['kind' => 'children', 'xs' => [7]]), 'TypeError');
$refused('a child that is a string', static fn() => \vozend_tree(['kind' => 'children', 'xs' => ['leaf']]), 'TypeError');
\vozend_fail_after(1);
$refused('a copy with a failed allocation', static function () use ($tree): void {
    try {
        \vozend_tree($tree);
    } finally {
        \vozend_fail_after(-1);
    }
}, 3);

// Dictionaries: unique keys, canonical order by Unicode scalar value, keys kept as strings.
$keys = [
    '', "\0", '0', '00', '007', '10', '2', '-0', '-1', '1e3', '1.0', ' 1', '9223372036854775807',
    '9223372036854775808', '__proto__', 'constructor', "\u{e9}", "e\u{301}", "\u{E000}", "\u{10000}", 'true', 'null',
];
$canonical = $keys;
\sort($canonical, SORT_STRING);
$pairsOf = static fn(array $order): array => \array_map(static fn(string $key): array => [$key, $branch($leaf(\strlen($key)), $leaf($big))], $order);
foreach ([$keys, \array_reverse($keys), $canonical] as $order) {
    $result = \vozend_entry_trees($pairsOf($order));
    $check($result === $pairsOf($canonical), 'entry_trees returns canonical order');
    $check(\array_filter(\array_column($result, 0), 'is_string') === \array_column($result, 0), 'every key comes back as a string');
}
$check(\vozend_entry_trees([]) === [], 'an empty dictionary is copied');
foreach ([['a', 'a'], ['10', '2', '10'], ['', '']] as $repeated) {
    $refused('a repeated key', static fn() => \vozend_entry_trees($pairsOf($repeated)), 4);
}
foreach ([['10', '010'], ['1', '1.0'], ["\u{e9}", "e\u{301}"], ['0', '-0']] as $distinct) {
    $check(\count(\vozend_entry_trees($pairsOf($distinct))) === 2, 'keys that only look alike are both kept');
}
// The extension passes the key's bytes on. The package refuses bytes that are not UTF-8.
foreach (["\xff", "\xc0\xaf", "\xed\xa0\x80", "\xf4\x90\x80\x80", "a\xe2\x82"] as $bytes) {
    $refused('a key that is not UTF-8', static fn() => \vozend_entry_trees([[$bytes, $leaf(1)]]), 1);
}
$refused('bad_entries', static fn() => \vozend_bad_entries($pairsOf(['a', 'b'])), 4);
$refused('pairs given as a map', static fn() => \vozend_entry_trees(['a' => $leaf(1)]), 'ValueError');
$refused('a pair of three', static fn() => \vozend_entry_trees([['a', $leaf(1), 7]]), 'ValueError');
$check(\vozend_live() === 0, 'nothing is live after the copies');

// Views. A context, roots, borrows, retained owners, visits.
$context = new Context();
$counts = static fn(): array => \array_slice($context->counts(), 0, 2);
$check($counts() === ['owners' => 0, 'live' => 0], 'a new context holds nothing');
$root = $context->tree($tree);
$check($counts() === ['owners' => 1, 'live' => 1] && $root->snapshot() === $tree, 'a root is one owner whose snapshot is the value');
$second = $root->child(1);
$fourth = $root->child(3);
$inner = $fourth->child(1);
$check($second->snapshot() === $leaf($big) && $inner->snapshot() === $leaf(PHP_INT_MAX), 'children and their children');
$check($counts() === ['owners' => 1, 'live' => 4], 'borrowed children take slots and own nothing');
$retained = $fourth->retain();
$check($counts() === ['owners' => 2, 'live' => 5], 'a retained child is a second owner');
$refused('a child past the end', static fn() => $root->child(4), 6);
$refused('a child of a leaf', static fn() => $second->child(0), 6);
$refused('a key looked up in a tree', static fn() => $root->lookup('a'), 1);
$root->close();
$check(!$root->isOpen(), 'closing zeroes the token');
$root->close();
foreach ([$second, $fourth, $inner] as $borrowed) {
    $refused('a borrow after its anchor closed', static fn() => $borrowed->snapshot(), 5);
}
$refused('a snapshot of a closed view', static fn() => $root->snapshot(), 5);
$check($retained->snapshot() === $branch($leaf(0), $leaf(PHP_INT_MAX)) && $counts() === ['owners' => 1, 'live' => 1], 'the retained child outlives its source');
unset($second, $fourth, $inner);

// A visited view is pinned while its callback runs.
$seen = ['calls' => 0, 'busy' => [], 'snapshot' => null];
$retained->visit(static function () use ($context, $retained, &$seen): void {
    ++$seen['calls'];
    $seen['busy'][] = $context->destroy();
    $retained->visit(static function () use ($context, &$seen): void {
        ++$seen['calls'];
        $seen['busy'][] = $context->destroy();
    });
    $seen['snapshot'] = $retained->snapshot();
    $retained->close();
});
$check($seen === ['calls' => 2, 'busy' => [7, 7], 'snapshot' => $branch($leaf(0), $leaf(PHP_INT_MAX))], 'a callback cannot destroy the context and can read and close its view');
$refusedBy['native'] += 2;
$check($context->isOpen() && !$retained->isOpen() && $counts() === ['owners' => 0, 'live' => 0], 'the visited view is gone after the callback');
// An exception leaves the callback, the package returns, and the same exception arrives.
$root = $context->tree($tree);
foreach ([new \DomainException('caller error'), new \TypeError('caller type error')] as $error) {
    try {
        $root->visit(static function () use ($error): void {
            throw $error;
        });
        $check(false, 'an exception from the callback was lost');
    } catch (\Throwable $caught) {
        $check($caught === $error, 'the callback\'s own exception comes out of visit');
    }
    $check($root->snapshot() === $tree, 'the view is readable after a throwing callback');
}
$refused('a root 64 steps deep', static fn() => $context->tree($chain(64)), 2);
$context->failAfter(0);
$refused('a root with a failed allocation', static function () use ($context, $tree): void {
    try {
        $context->tree($tree);
    } finally {
        $context->failAfter(-1);
    }
}, 3);
$check($counts() === ['owners' => 1, 'live' => 1], 'refused roots left nothing behind');

// A dictionary View: canonical order, lookup by exact key.
$dictionary = $context->entryTrees($pairsOf(\array_reverse($keys)));
$check($dictionary->snapshot() === $pairsOf($canonical), 'a dictionary View is in canonical order');
foreach (['10', '007', '', '9223372036854775808'] as $key) {
    $check($dictionary->lookup($key)->snapshot() === $branch($leaf(\strlen($key)), $leaf($big)), 'a looked-up value');
}
$refused('an absent key', static fn() => $dictionary->lookup('010'), 6);
$refused('a dictionary with a repeated key', static fn() => $context->entryTrees($pairsOf(['a', 'a'])), 4);
$check($dictionary->child(0)->snapshot() === $branch($leaf(0), $leaf($big)), 'the value at an index is a tree');

// PHP's own lifetime. The free handler closes a view when its last reference goes.
$before = \vozend_stats()['viewsFreed'];
$held = $counts()['owners'];
$scoped = static function () use ($context, $tree, $counts): int {
    $local = $context->tree($tree);
    $child = $local->child(0);
    return $counts()['owners'];
};
$check($scoped() === $held + 1 && $counts()['owners'] === $held, 'leaving a scope closes the owner made in it');
$dropped = $context->tree($tree);
$dropped = null;
$check($counts()['owners'] === $held, 'dropping the last reference closes the owner');
$holder = new \stdClass();
$holder->view = $context->tree($tree);
$holder->self = $holder;
$holder = null;
$check($counts()['owners'] === $held + 1, 'a View in a reference cycle is still open');
\gc_collect_cycles();
$check($counts()['owners'] === $held, 'the cycle collector closed it');
// Three owners were closed that way. The borrow in the scope had expired with its owner.
$check(\vozend_stats()['viewsFreed'] - $before === 3, 'the free handler did the closing');
// A view keeps its context alive, and the context goes with its last view.
$freed = \vozend_stats()['contextsFreed'];
$orphan = (new Context())->tree($leaf(5));
$check($orphan->snapshot() === $leaf(5) && \vozend_stats()['contextsFreed'] === $freed, 'a view keeps its context alive');
unset($orphan);
$check(\vozend_stats()['contextsFreed'] === $freed + 1, 'the context is destroyed with its last view');
// What a PHP object of these classes cannot do.
$check($outcome(static fn() => clone $root) === 'Error', 'a view cannot be cloned');
$check($outcome(static fn() => new View()) === 'Error', 'a view cannot be constructed');
$check($outcome(static fn() => \serialize($root)) === 'Exception', 'a view cannot be serialized');
$check($outcome(static function () use ($root): void {
    $root->extra = 1;
}) === 'Error', 'a view takes no dynamic property');

// Declared parameter types. Each row is one call, with what a strict caller
// and a weak caller must see. Arguments inside an array are never converted.
$strictCaller = $outcome(static fn() => (static fn(string $key): string => $key)(10)) === 'TypeError';
$numbers = $context->tree($branch($leaf(100), $leaf(101), $leaf(102)));
$words = $context->entryTrees([['', $leaf(0)], ['1', $leaf(1)], ['10', $leaf(10)], ['1.5', $leaf(15)], ['a', $leaf(7)]]);
$text = new class () {
    public function __toString(): string
    {
        return '10';
    }
};
$at = static fn(int $n): string => 'value ' . \json_encode($leaf($n));
$seven = 'value {"item":7,"count":1}';
$table = [
    // A key declared as string.
    'lookup("10")' => [static fn() => $words->lookup('10'), $at(10), $at(10)],
    'lookup(10)' => [static fn() => $words->lookup(10), 'TypeError', $at(10)],
    'lookup(10.0)' => [static fn() => $words->lookup(10.0), 'TypeError', $at(10)],
    'lookup(1.5)' => [static fn() => $words->lookup(1.5), 'TypeError', $at(15)],
    'lookup(true)' => [static fn() => $words->lookup(true), 'TypeError', $at(1)],
    'lookup(false)' => [static fn() => $words->lookup(false), 'TypeError', $at(0)],
    'lookup(null)' => [static fn() => $words->lookup(null), 'TypeError', $at(0) . ' with Deprecated'],
    'lookup(Stringable "10")' => [static fn() => $words->lookup($text), 'TypeError', $at(10)],
    'lookup(["10"])' => [static fn() => $words->lookup(['10']), 'TypeError', 'TypeError'],
    'lookup("a", "extra")' => [static fn() => $words->lookup('a', 'extra'), 'ArgumentCountError', 'ArgumentCountError'],
    'a PHP function with an extra argument' => [static fn() => (static fn(string $key): string => $key)('a', 'extra'), 'value "a"', 'value "a"'],
    // An index declared as int.
    'child(1)' => [static fn() => $numbers->child(1), $at(101), $at(101)],
    'child("1")' => [static fn() => $numbers->child('1'), 'TypeError', $at(101)],
    'child(" 1")' => [static fn() => $numbers->child(' 1'), 'TypeError', $at(101)],
    'child("1.0")' => [static fn() => $numbers->child('1.0'), 'TypeError', $at(101)],
    'child(1.0)' => [static fn() => $numbers->child(1.0), 'TypeError', $at(101)],
    'child(1.5)' => [static fn() => $numbers->child(1.5), 'TypeError', $at(101) . ' with Deprecated'],
    'child("1.5")' => [static fn() => $numbers->child('1.5'), 'TypeError', $at(101) . ' with Deprecated'],
    'child(true)' => [static fn() => $numbers->child(true), 'TypeError', $at(101)],
    'child(null)' => [static fn() => $numbers->child(null), 'TypeError', $at(100) . ' with Deprecated'],
    'child("1abc")' => [static fn() => $numbers->child('1abc'), 'TypeError', 'TypeError'],
    'child(-1)' => [static fn() => $numbers->child(-1), 'ValueError', 'ValueError'],
    'child(PHP_INT_MAX)' => [static fn() => $numbers->child(PHP_INT_MAX), 'ValueError', 'ValueError'],
    'child()' => [static fn() => $numbers->child(), 'ArgumentCountError', 'ArgumentCountError'],
    // A natural number declared as int|string.
    'checked(7, 1)' => [static fn() => \vozend_checked(7, 1), $seven, $seven],
    'checked("7", "1")' => [static fn() => \vozend_checked('7', '1'), $seven, $seven],
    'checked(count: 1, item: 7)' => [static fn() => \vozend_checked(count: 1, item: 7), $seven, $seven],
    'checked(7.0, 1)' => [static fn() => \vozend_checked(7.0, 1), 'TypeError', $seven],
    'checked(7.5, 1)' => [static fn() => \vozend_checked(7.5, 1), 'TypeError', $seven . ' with Deprecated'],
    'checked(true, 1)' => [static fn() => \vozend_checked(true, 1), 'TypeError', 'value {"item":1,"count":1}'],
    'checked(null, 1)' => [static fn() => \vozend_checked(null, 1), 'TypeError', 'value {"item":0,"count":1} with Deprecated'],
    'checked("1e3", 1)' => [static fn() => \vozend_checked('1e3', 1), 'ValueError', 'ValueError'],
    'checked(1)' => [static fn() => \vozend_checked(1), 'ArgumentCountError', 'ArgumentCountError'],
    'checked(1, 1, 1)' => [static fn() => \vozend_checked(1, 1, 1), 'ArgumentCountError', 'ArgumentCountError'],
    // The same number declared as mixed and checked by the extension.
    'checked_exact(7, 1)' => [static fn() => \vozend_checked_exact(7, 1), $seven, $seven],
    'checked_exact("7", "1")' => [static fn() => \vozend_checked_exact('7', '1'), $seven, $seven],
    'checked_exact(7.0, 1)' => [static fn() => \vozend_checked_exact(7.0, 1), 'TypeError', 'TypeError'],
    'checked_exact(7.5, 1)' => [static fn() => \vozend_checked_exact(7.5, 1), 'TypeError', 'TypeError'],
    'checked_exact(true, 1)' => [static fn() => \vozend_checked_exact(true, 1), 'TypeError', 'TypeError'],
    'checked_exact(null, 1)' => [static fn() => \vozend_checked_exact(null, 1), 'TypeError', 'TypeError'],
    // Values inside an array.
    'tree with n 7.0' => [static fn() => \vozend_tree(['kind' => 'leaf', 'n' => 7.0]), 'TypeError', 'TypeError'],
    'tree with n true' => [static fn() => \vozend_tree(['kind' => 'leaf', 'n' => true]), 'TypeError', 'TypeError'],
    'pairs with the key 10' => [static fn() => \vozend_entry_trees([[10, $leaf(1)]]), 'TypeError', 'TypeError'],
    'tree("leaf")' => [static fn() => \vozend_tree('leaf'), 'TypeError', 'TypeError'],
    // A callback declared as callable.
    'visit("no_such_function")' => [static fn() => $numbers->visit('no_such_function'), 'TypeError', 'TypeError'],
    'visit(null)' => [static fn() => $numbers->visit(null), 'TypeError', 'TypeError'],
    'visit("strlen")' => [static fn() => $numbers->visit('strlen'), 'ArgumentCountError', 'ArgumentCountError'],
];
$typed = [];
foreach ($table as $label => [$call, $strict, $weak]) {
    $typed[$label] = $outcome($call);
    $check($typed[$label] === ($strictCaller ? $strict : $weak), "$label gave {$typed[$label]}");
    $check(\vozend_live() === 0 && $numbers->snapshot() === $branch($leaf(100), $leaf(101), $leaf(102)), "$label left the package as it was");
}
$differ = \count(\array_filter($table, static fn(array $row): bool => $row[1] !== $row[2]));

// A destroyed context refuses its views without touching the package.
foreach ([$root, $dictionary, $numbers] as $open) {
    $open->close();
}
$check($counts() === ['owners' => 1, 'live' => 1], 'only the last dictionary is open');
$check($context->destroy() === 0 && !$context->isOpen(), 'a context is destroyed with an owner still open');
$check($outcome(static fn() => $words->snapshot()) === 'Error' && $outcome(static fn() => $context->counts()) === 'Error', 'a destroyed context refuses every call');
unset($words);
$stats = \vozend_stats();
$check($stats['contextsOpened'] === $stats['contextsDestroyed'] + $stats['contextsFreed'], 'every context was destroyed');
$check($stats['outputsDropped'] === 0 && $stats['jumpsCarried'] === 0 && \vozend_live() === 0, 'no jump happened and nothing is live');
echo \json_encode([
    'host' => 'php-zend', 'suite' => 'checks', 'php' => PHP_VERSION, 'intSize' => PHP_INT_SIZE, 'checks' => $checks,
    'rejected' => \array_sum($refusedBy), 'refusedBy' => $refusedBy, 'strictCaller' => $strictCaller,
    'identity' => $identity, 'rows' => \count($table), 'rowsThatDiffer' => $differ, 'typed' => $typed, 'stats' => $stats, 'live' => \vozend_live(),
], JSON_UNESCAPED_SLASHES), "\n";
