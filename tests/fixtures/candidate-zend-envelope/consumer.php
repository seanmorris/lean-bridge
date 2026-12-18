<?php
declare(strict_types=1);

use LeanRecursive\{Envelope, Err, TreeBranch};
use function LeanRecursive\envelope;

function roundTripTree(int $depth): void {
    $tree = new TreeBranch([]);
    for ($i = 0; $i < $depth; ++$i) {
        $tree = new TreeBranch([$tree]);
    }
    $input = new Envelope($tree, [], null, new Err('field-test'), null);
    $result = envelope($input);
    if ($result === $input || !$result->equals($input)) {
        throw new RuntimeException('Envelope was not copied by value');
    }
    $actual = $result->tree;
    for ($i = $depth; $i >= 0; --$i) {
        if (!$actual instanceof TreeBranch || $actual === $tree || count($actual->children) !== ($i === 0 ? 0 : 1)) {
            throw new RuntimeException('Recursive tree field changed');
        }
        if ($i > 0) {
            $actual = $actual->children[0];
            $tree = $tree->children[0];
        }
    }
}
roundTripTree(0);
roundTripTree(12);
try {
    new Envelope(new stdClass(), [], null, new Err('field-test'), null);
    throw new RuntimeException('Wrong tree field type was accepted');
} catch (TypeError $expected) {
}
roundTripTree(1);
echo "Envelope.tree: empty, depth 12, wrong field type rejected, recovery passed";
