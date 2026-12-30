<?php

/**
 * An installed PHP caller for the live Views of M6, through FFI.
 * Run it as `php -d extension=ffi views.php PACKAGE_ROOT`.
 *
 * It follows the stated rules of the View interface: a closed token is
 * zeroed and a kept copy is stale, children borrow from their anchor, a
 * retained child owns itself, a visit pins its view, pass-back needs the
 * exact site, an edit makes a new root, and a refusal changes nothing.
 * The last part is PHP's own: owners released by object destruction and by
 * the cycle collector.
 */

declare(strict_types=1);

require __DIR__ . '/Vo.php';
require __DIR__ . '/Check.php';

use Vo\Check;
use Vo\Package;
use Vo\Refused;
use Vo\View;
use Vo\Views;

$package = new Package($argv[1]);
$views = new Views($package);
$big = '680564733841876926926749214863536422913';
$leaf = static fn(int|string $n): array => ['kind' => 'leaf', 'n' => $n];
$branch = static fn(array ...$trees): array => ['kind' => 'children', 'xs' => $trees];
$nestedBranch = static fn(array ...$pairs): array => ['kind' => 'branch', 'children' => ['pairs' => $pairs]];
$checked = ['item' => $big, 'count' => 5];
$deep = $branch($leaf($big));
$tree = $branch($leaf(3), $leaf(5), $deep);
$other = $leaf(13);
$flat = ['pairs' => [['b', $leaf(3)], ['a', $tree], ['b', $leaf(5)]]];
$dict = ['pairs' => [['', $leaf(5)], ['a', $tree], ['b', $leaf(3)]]];
$nested = $nestedBranch(['a', $nestedBranch(['k', $leaf($big)])], ['b', $leaf(7)]);
$nestedOther = $leaf(11);
$fixture = [
    Views::CHECKED => ['checked', $checked], Views::TREE => ['tree', $tree], Views::ENTRIES => ['entries', $flat],
    Views::NESTED => ['nested', $nested], Views::ENTRY_TREES => ['entries', $dict], Views::HASH_TREES => ['entries', $dict],
    Views::NESTED_TREES => ['nested', $nested],
];
$sites = \array_keys($fixture);
$rootAt = static fn(int $site): View => $views->root($site, $fixture[$site][1]);
$is = static function (View $view, string $shape, mixed $expected, string $label) use ($views): void {
    Check::same($views->snapshot($view, $shape), $expected, $label);
};
$owners = static fn(): int => $views->counts()['owners'];
$live = static fn(): int => $views->counts()['live'];
$stale = static fn(string $label, callable $attempt) => Check::refused($label, $attempt, Views::STALE);
// After a refusal an ordinary sequence must still work and leave nothing behind.
Check::$recover = static function () use ($views, $checked): void {
    $before = $views->counts();
    $view = $views->root(Views::CHECKED, $checked);
    Check::same($views->snapshot($view, 'checked'), $checked, 'a valid sequence works after a refusal');
    $view->close();
    $after = $views->counts();
    Check::same([$after['owners'], $after['live']], [$before['owners'], $before['live']], 'a valid sequence leaves nothing behind');
};
Check::same([$owners(), $live()], [0, 0], 'a new context holds nothing');

// Tokens: a closed token is zeroed and closes again. A copy kept from before is stale.
$root = $views->root(Views::TREE, $tree);
Check::same([$owners(), $live()], [1, 1], 'a root is one owner in one slot');
$is($root, 'tree', $tree, 'a snapshot is the value');
$kept = $root->copy();
$root->close();
Check::that(!$root->isOpen(), 'closing zeroes the token');
$root->close();
Check::same([$owners(), $live()], [0, 0], 'a closed root is gone');
$stale('closing a stale copy', static fn() => $kept->close());
Check::that($kept->isOpen(), 'a refused close leaves its token alone');
$stale('a snapshot through a stale copy', static fn() => $views->snapshot($kept, 'tree'));
$stale('retaining a stale copy', static fn() => $views->retain($kept));
$stale('a child of a stale copy', static fn() => $views->child($kept, 0));
$stale('passing a stale copy', static fn() => $views->pass(Views::TREE, $kept));
$again = $views->root(Views::TREE, $other);
$stale('a stale copy after the slot is reused', static fn() => $views->snapshot($kept, 'tree'));
$is($again, 'tree', $other, 'the new owner is unaffected');
$again->close();
$kept->forget();

// Children borrow from their anchor and expire with it. A retained child owns itself.
$root = $views->root(Views::TREE, $tree);
$first = $views->child($root, 0);
$third = $views->child($root, 2);
$inner = $views->child($third, 0);
Check::same([$owners(), $live()], [1, 4], 'borrowed children take slots and own nothing');
$is($first, 'tree', $leaf(3), 'the first child');
$is($third, 'tree', $deep, 'the third child');
$is($inner, 'tree', $leaf($big), 'a child of a child');
Check::refused('a child past the end', static fn() => $views->child($root, 3));
Check::refused('a child of a leaf', static fn() => $views->child($first, 0));
$retained = $views->retain($third);
Check::same([$owners(), $live()], [2, 5], 'a retained child is a second owner');
$root->close();
foreach ([$first, $third, $inner] as $borrowed) {
    $stale('a borrow after its anchor closed', static fn() => $views->snapshot($borrowed, 'tree'));
    $borrowed->forget();
}
Check::same([$owners(), $live()], [1, 1], 'closing the anchor freed its borrows');
$is($retained, 'tree', $deep, 'the retained child still works');
$under = $views->child($retained, 0);
Check::same($live(), 2, 'a borrow from the retained owner');
$under->close();
Check::same([$owners(), $live()], [1, 1], 'a borrow can be closed on its own');
$retained->close();

// A visited view is pinned while its callback runs.
$root = $views->root(Views::TREE, $tree);
$seen = ['calls' => 0, 'inner' => 0, 'busy' => [], 'snapshot' => null];
$views->visit($root, static function () use ($views, $root, &$seen): void {
    ++$seen['calls'];
    $seen['busy'][] = $views->destroy();
    $views->visit($root, static function () use ($views, &$seen): void {
        ++$seen['inner'];
        $seen['busy'][] = $views->destroy();
    });
    $seen['snapshot'] = $views->snapshot($root, 'tree');
    $root->close();
});
Check::same([$seen['calls'], $seen['inner']], [1, 1], 'each callback ran once');
Check::same($seen['busy'], [Views::BUSY, Views::BUSY], 'the context cannot be destroyed from inside a callback');
Check::$rejected += 2;
Check::$layers['native'] += 2;
Check::same($seen['snapshot'], $tree, 'the pinned view can be read inside its callback');
Check::that(!$root->isOpen() && $views->isOpen(), 'closing the visited view inside its callback is allowed');
Check::same([$owners(), $live()], [0, 0], 'the visited view is gone after the callback');
// Whatever the callback throws comes out of visit once the package has unpinned the view.
$root = $views->root(Views::TREE, $tree);
foreach ([new \DomainException('caller error'), new \TypeError('caller type error')] as $error) {
    try {
        $views->visit($root, static function () use ($error): void {
            throw $error;
        });
        Check::that(false, 'an exception from the callback was lost');
    } catch (\Throwable $caught) {
        Check::that($caught === $error, 'the callback\'s own exception comes out of visit');
    }
    $is($root, 'tree', $tree, 'the view is readable after a throwing callback');
}
$root->close();
Check::same([$owners(), $live()], [0, 0], 'a throwing callback leaves nothing pinned or open');
$ran = 0;
$gone = $views->root(Views::TREE, $other);
$copy = $gone->copy();
$gone->close();
$stale('visiting a stale copy', static function () use ($views, $copy, &$ran): void {
    $views->visit($copy, static function () use (&$ran): void {
        ++$ran;
    });
});
Check::same($ran, 0, 'a refused visit never calls back');
$copy->forget();

// Passing back needs the exact site and makes a new owner without a snapshot.
foreach ($sites as $site) {
    [$shape, $value] = $fixture[$site];
    $root = $rootAt($site);
    foreach ([0, ...$sites, 8] as $wrong) {
        if ($wrong !== $site) {
            Check::refused("passing site $site as $wrong", static fn() => $views->pass($wrong, $root));
        }
    }
    $before = $views->counts();
    $passed = $views->pass($site, $root);
    $after = $views->counts();
    Check::same([$after['owners'], $after['passes'], $after['snapshots']], [$before['owners'] + 1, $before['passes'] + 1, $before['snapshots']], "passing site $site makes an owner and no snapshot");
    $root->close();
    $is($passed, $shape, $value, "the passed owner of site $site outlives its source");
    $passed->close();
}
$pairs = $rootAt(Views::ENTRIES);
$child = $views->child($pairs, 1);
Check::refused('passing a child of plain pairs as pairs', static fn() => $views->pass(Views::ENTRIES, $child));
$passed = $views->pass(Views::TREE, $child);
$pairs->close();
$child->forget();
$is($passed, 'tree', $tree, 'a child of plain pairs is a tree');
$passed->close();
// A root function is told its site, and serves only its own.
foreach ($sites as $site) {
    if (!\in_array($site, [Views::ENTRIES, Views::ENTRY_TREES, Views::HASH_TREES], true)) {
        Check::refused("vo_entries at site $site", static fn() => $views->rootAt('vo_entries', $site, $dict));
    }
    if (!\in_array($site, [Views::NESTED, Views::NESTED_TREES], true)) {
        Check::refused("vo_nested at site $site", static fn() => $views->rootAt('vo_nested', $site, $nested));
    }
}
Check::same([$owners(), $live()], [0, 0], 'nothing is left after passing');

// Edits make a new root. The view edited and the view a part came from stay as they were.
$root = $rootAt(Views::CHECKED);
$edited = $views->replaceFields($root, ['item' => 7, 'count' => 11]);
$is($edited, 'checked', ['item' => 7, 'count' => 11], 'replaced fields');
$is($root, 'checked', $checked, 'the original checked record');
Check::refused('a zero count at the root', static fn() => $views->root(Views::CHECKED, ['item' => 7, 'count' => 0]), Views::REJECTED);
Check::refused('a zero count in an edit', static fn() => $views->replaceFields($root, ['item' => 7, 'count' => 0]), Views::REJECTED);
Check::refused('a child of a checked record', static fn() => $views->child($root, 0));
Check::refused('a tree snapshot of a checked record', static fn() => $views->snapshot($root, 'tree'));
$root->close();
$edited->close();

$root = $rootAt(Views::TREE);
$part = $views->root(Views::TREE, $other);
$edited = $views->replaceElement($root, 1, $part);
$swapped = $views->replaceVariant($root, $part);
$is($edited, 'tree', $branch($leaf(3), $other, $deep), 'a replaced element');
$is($swapped, 'tree', $other, 'a replaced variant');
$is($root, 'tree', $tree, 'the original tree');
$is($part, 'tree', $other, 'the part that was passed in');
Check::refused('replacing an element past the end', static fn() => $views->replaceElement($root, 3, $part));
Check::refused('replacing an element of a leaf', static fn() => $views->replaceElement($part, 0, $root));
Check::refused('looking up a key in a tree', static fn() => $views->lookup($root, 'a'));
Check::refused('an entries snapshot of a tree', static fn() => $views->snapshot($root, 'entries'));
$root->close();
$part->close();
$is($edited, 'tree', $branch($leaf(3), $other, $deep), 'the edited root outlives both sources');
$edited->close();
$swapped->close();

$root = $rootAt(Views::ENTRIES);
$part = $views->root(Views::TREE, $other);
$edited = $views->replaceElement($root, 2, $part);
$is($edited, 'entries', ['pairs' => [['b', $leaf(3)], ['a', $tree], ['b', $other]]], 'a replaced pair keeps its key, the order and the repeated key');
$is($root, 'entries', $flat, 'the original pairs');
foreach (['lookup' => static fn() => $views->lookup($root, 'a'), 'insert' => static fn() => $views->insert($root, 'c', $part), 'remove' => static fn() => $views->remove($root, 'a')] as $name => $attempt) {
    Check::refused("$name on plain pairs", $attempt);
}
$root->close();
$edited->close();

$root = $rootAt(Views::NESTED);
$nestedPart = $views->root(Views::NESTED, $nestedOther);
$edited = $views->replaceElement($root, 0, $nestedPart);
$is($edited, 'nested', $nestedBranch(['a', $nestedOther], ['b', $leaf(7)]), 'a replaced nested pair');
$is($root, 'nested', $nested, 'the original nested value');
Check::refused('a tree as a nested part', static fn() => $views->replaceElement($root, 0, $part));
$root->close();
$edited->close();
$nestedPart->close();

// Dictionaries: unique keys in canonical order, lookup, insert of an absent key, removal of a present one.
foreach ([Views::ENTRY_TREES, Views::HASH_TREES] as $site) {
    $root = $views->root($site, ['pairs' => \array_reverse($dict['pairs'])]);
    $is($root, 'entries', $dict, "site $site is in canonical order");
    Check::refused("site $site with a repeated key", static fn() => $views->root($site, ['pairs' => [['a', $other], ['a', $other]]]), Views::REJECTED);
    $found = $views->lookup($root, 'a');
    $is($found, 'tree', $tree, 'a looked-up value');
    Check::refused('looking up an absent key', static fn() => $views->lookup($root, 'absent'), Views::MISSING);
    $grown = $views->insert($root, 'c', $part);
    $is($grown, 'entries', ['pairs' => [...$dict['pairs'], ['c', $other]]], 'an inserted key');
    Check::refused('inserting a present key', static fn() => $views->insert($root, 'a', $part));
    $less = $views->remove($root, 'a');
    $is($less, 'entries', ['pairs' => [$dict['pairs'][0], $dict['pairs'][2]]], 'a removed key');
    Check::refused('removing an absent key', static fn() => $views->remove($root, 'absent'), Views::MISSING);
    $is($root, 'entries', $dict, 'the original dictionary');
    // Numeric text is text. A key is never coerced, in either typing mode.
    $numeric = $views->root($site, ['pairs' => [['10', $leaf(1)], ['010', $leaf(2)], ['2', $leaf(3)]]]);
    $is($numeric, 'entries', ['pairs' => [['010', $leaf(2)], ['10', $leaf(1)], ['2', $leaf(3)]]], 'numeric keys are ordered as text');
    $ten = $views->lookup($numeric, '10');
    $is($ten, 'tree', $leaf(1), 'the key "10"');
    Check::refused('the key " 10"', static fn() => $views->lookup($numeric, ' 10'), Views::MISSING);
    foreach ([10, 10.0, true, null, ['10']] as $bad) {
        Check::refused('a key of type ' . \gettype($bad), static fn() => $views->lookup($numeric, $bad), 'php');
        Check::refused('inserting under a key of type ' . \gettype($bad), static fn() => $views->insert($numeric, $bad, $part), 'php');
    }
    Check::refused('an index given as text', static fn() => $views->child($numeric, '0'), 'php');
    Check::refused('a negative index', static fn() => $views->child($numeric, -1), 'php');
    $ten->forget();
    $numeric->close();
    $root->close();
    $stale('a looked-up value after its dictionary closed', static fn() => $views->snapshot($found, 'tree'));
    $found->forget();
    $grown->close();
    $less->close();
}
$root = $views->root(Views::NESTED_TREES, $nestedBranch(['b', $leaf(7)], ['a', $nestedBranch(['k', $leaf($big)])]));
$is($root, 'nested', $nested, 'the nested dictionary is in canonical order');
$found = $views->lookup($root, 'a');
$deeper = $views->lookup($found, 'k');
$is($deeper, 'nested', $leaf($big), 'a lookup inside a looked-up branch');
Check::refused('an absent nested key', static fn() => $views->lookup($found, 'a'), Views::MISSING);
Check::refused('a repeated nested key', static fn() => $views->root(Views::NESTED_TREES, $nestedBranch(['a', $leaf(1)], ['a', $leaf(2)])), Views::REJECTED);
$nestedPart = $views->root(Views::NESTED_TREES, $nestedOther);
$grown = $views->insert($root, 'c', $nestedPart);
$is($grown, 'nested', $nestedBranch(['a', $nestedBranch(['k', $leaf($big)])], ['b', $leaf(7)], ['c', $nestedOther]), 'an inserted nested key');
Check::refused('a key of a nested leaf', static fn() => $views->lookup($nestedPart, 'a'));
foreach ([$found, $deeper] as $borrowed) {
    $borrowed->forget();
}
foreach ([$root, $grown, $nestedPart, $part] as $owner) {
    $owner->close();
}
Check::same([$owners(), $live()], [0, 0], 'nothing is left after the edits');

// A failed allocation changes nothing, and the next call works.
$root = $rootAt(Views::TREE);
$part = $views->root(Views::TREE, $other);
$dictionary = $rootAt(Views::ENTRY_TREES);
$held = $views->counts();
$failing = [
    'a root' => static fn() => $views->root(Views::TREE, $tree),
    'a retain' => static fn() => $views->retain($root),
    'a pass' => static fn() => $views->pass(Views::TREE, $root),
    'an element edit' => static fn() => $views->replaceElement($root, 0, $part),
    'a variant edit' => static fn() => $views->replaceVariant($root, $part),
    'an insert' => static fn() => $views->insert($dictionary, 'c', $part),
    'a removal' => static fn() => $views->remove($dictionary, 'a'),
    'a snapshot' => static fn() => $views->snapshot($root, 'tree'),
];
foreach ($failing as $label => $attempt) {
    Check::refused("$label with a failed allocation", static function () use ($views, $attempt): void {
        $views->failAfter(0);
        try {
            $attempt();
        } finally {
            $views->failAfter(-1);
        }
    }, Views::ALLOC);
}
$now = $views->counts();
Check::same([$now['owners'], $now['live'], $now['passes']], [$held['owners'], $held['live'], $held['passes']], 'failed allocations changed no count');
$is($root, 'tree', $tree, 'the tree is as it was');
$is($dictionary, 'entries', $dict, 'the dictionary is as it was');
$tooDeep = $leaf(1);
for ($step = 0; $step < 200; ++$step) {
    $tooDeep = $branch($tooDeep);
}
Check::refused('a tree 200 steps deep', static fn() => $views->root(Views::TREE, $tooDeep), Views::LIMIT);

// A token is checked field by field. A changed token reaches nothing and harms nothing.
foreach (['runtime', 'slot', 'generation', 'seal'] as $field) {
    foreach ([0, 21, 42, 63] as $bit) {
        $forged = $root->copy();
        $forged->token->{$field} ^= 1 << $bit;
        Check::refused("a snapshot with $field bit $bit changed", static fn() => $views->snapshot($forged, 'tree'));
        Check::refused("a retain with $field bit $bit changed", static fn() => $views->retain($forged));
        Check::refused("a child with $field bit $bit changed", static fn() => $views->child($forged, 0));
        Check::refused("an edit with $field bit $bit changed", static fn() => $views->replaceVariant($root, $forged));
        Check::refused("a close with $field bit $bit changed", static fn() => $forged->close());
        $forged->forget();
        $is($root, 'tree', $tree, 'the real owner is unharmed');
    }
}
$zero = $root->copy();
$zero->forget();
$zero->close();
Check::refused('a snapshot through the zero token', static fn() => $views->snapshot($zero, 'tree'));
Check::refused('a retain of the zero token', static fn() => $views->retain($zero));

// A ticket carries an owner from one holder to the next, once.
$twin = $views->retain($root);
$borrow = $views->child($root, 0);
Check::refused('transferring a borrow', static fn() => $views->transfer($borrow));
$before = $root->copy();
$held = $views->counts();
$ticket = $views->transfer($root);
Check::that(!$root->isOpen() && $ticket->isOpen(), 'a transfer zeroes its source');
Check::same([$owners(), $live()], [$held['owners'], $held['live'] - 1], 'the ticket still owns the value and the borrow is gone');
$stale('the source after a transfer', static fn() => $views->snapshot($before, 'tree'));
$stale('a borrow of the source after a transfer', static fn() => $views->snapshot($borrow, 'tree'));
Check::refused('a ticket used as a view', static fn() => $views->snapshot($ticket, 'tree'));
$spent = $ticket->copy();
$taken = $views->take($ticket);
Check::that(!$ticket->isOpen() && $taken->isOpen(), 'a take zeroes its ticket');
$is($taken, 'tree', $tree, 'the taken owner');
$stale('taking a spent ticket', static fn() => $views->take($spent));
// The copy is forgotten afterwards: a PHP object that still held a live token would close it.
$ownerCopy = $taken->copy();
Check::refused('taking an owner token', static fn() => $views->take($ownerCopy));
$ownerCopy->forget();
$is($taken, 'tree', $tree, 'the owner is unharmed by that');
$unclaimed = $views->transfer($taken);
$unclaimed->close();
$is($twin, 'tree', $tree, 'a retained twin is unaffected by transfers');
foreach ([$before, $borrow, $spent] as $leftover) {
    $leftover->forget();
}

// vo_info reports on a live view and changes nothing.
$info = $views->info($twin);
Check::same($views->info($views->retain($twin)), $info, 'equal views report alike');
Check::same($info['size'], 3, 'a tree of three children has size 3');
$flatRoot = $rootAt(Views::ENTRIES);
$nestedRoot = $rootAt(Views::NESTED);
Check::same([$views->info($flatRoot)['size'], $views->info($nestedRoot)['size']], [3, 2], 'pairs report their number of pairs');
$flatRoot->close();
$nestedRoot->close();

// A view belongs to the context that made it. A second context is separate.
$second = new Views($package);
$theirs = $second->root(Views::TREE, $other);
Check::refused('a view of another context', static fn() => $views->snapshot($theirs, 'tree'));
Check::refused('retaining a view of another context', static fn() => $views->retain($theirs));
try {
    $second->snapshot($twin, 'tree');
    Check::that(false, 'the second context read a view of the first');
} catch (Refused) {
    ++Check::$rejected;
    ++Check::$layers['native'];
    ++Check::$checks;
}
$foreignTicket = $views->transfer($twin);
try {
    $second->take($foreignTicket);
    Check::that(false, 'the second context took a ticket of the first');
} catch (Refused) {
    ++Check::$rejected;
    ++Check::$layers['native'];
    ++Check::$checks;
}
$twin = $views->take($foreignTicket);
Check::same($second->snapshot($theirs, 'tree'), $other, 'the second context serves its own view');
// What destroying a context that still holds an owner says is recorded, not required.
$destroyWithOwner = $second->destroy();
if ($destroyWithOwner !== Views::OK) {
    $theirs->close();
    Check::same($second->destroy(), Views::OK, 'the second context is destroyed once it is empty');
} else {
    $theirs->forget();
}
Check::that(!$second->isOpen(), 'the second context is gone');
$is($twin, 'tree', $tree, 'the first context is unaffected');
$twin->close();
$part->close();
$dictionary->close();

// PHP's own lifetime. Destroying the last reference to a View closes it.
Check::same([$owners(), $live()], [0, 0], 'every explicit owner is closed');
$scoped = static function () use ($views, $tree, $owners): int {
    $local = $views->root(Views::TREE, $tree);
    $child = $views->child($local, 0);
    return $owners();
};
Check::same($scoped(), 1, 'an owner lives while its PHP object does');
Check::same([$owners(), $live()], [0, 0], 'leaving the scope closed the owner and its borrow');
$dropped = $views->root(Views::TREE, $tree);
$dropped = null;
Check::same($owners(), 0, 'dropping the last reference closes the owner');
// A View caught in a reference cycle is closed by the cycle collector, not before.
$holder = new \stdClass();
$holder->view = $views->root(Views::TREE, $tree);
$holder->self = $holder;
$holder = null;
Check::same($owners(), 1, 'a View in a cycle is still open');
\gc_collect_cycles();
Check::same($owners(), 0, 'the cycle collector closed it');
// An exception thrown between open and close still releases the owner.
try {
    $local = $views->root(Views::TREE, $tree);
    throw new \DomainException('caller error');
} catch (\DomainException) {
    unset($local);
}
Check::same([$owners(), $live()], [0, 0], 'an owner is released when an exception unwinds past it');

$typed = static fn(string $key): string => $key;
try {
    $coercion = $typed(10) === '10' ? 'coerced' : 'changed';
} catch (\TypeError) {
    $coercion = 'refused';
}
$final = $views->counts();
Check::same($views->destroy(), Views::OK, 'the context is destroyed');
Check::report('views', [
    'typedCallerWithInt' => $coercion, 'sites' => \count($sites), 'destroyWithLiveOwner' => $destroyWithOwner,
    'owners' => $final['owners'], 'live' => $final['live'],
]);
