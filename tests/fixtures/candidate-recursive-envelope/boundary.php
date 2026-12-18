<?php
declare(strict_types=0);
require __DIR__ . '/vendor/autoload.php';

use LeanRecursive\{Envelope, Err, TreeBranch};
use function LeanRecursive\envelope;

function wrap(TreeBranch $tree): Envelope {
    return new Envelope($tree, [], null, new Err('unused'), null);
}
function roundTrip(int $depth): void {
    $tree = new TreeBranch([]);
    for ($i = 0; $i < $depth; ++$i) $tree = new TreeBranch([$tree]);
    $argument = wrap($tree);
    $result = envelope($argument);
    if ($argument === $result) throw new RuntimeException('Shared envelope');
    $actual = $result->tree;
    for ($i = $depth; $i >= 0; --$i) {
        if (!$actual instanceof TreeBranch || $actual === $tree || count($actual->children) !== ($i === 0 ? 0 : 1))
            throw new RuntimeException('Envelope.tree mismatch');
        if ($i === 0) break;
        $actual = $actual->children[0]; $tree = $tree->children[0];
    }
}
roundTrip(0); echo "envelope/empty=0\n";
roundTrip(12); echo "envelope/nested=12\n";
// Construct the cycle without letting the value constructor reject it instead of the public call.
$branch = new ReflectionClass(TreeBranch::class);
$cycle = $branch->newInstanceWithoutConstructor();
$branch->getProperty('children')->setValue($cycle, [$cycle]);
$valid = wrap(new TreeBranch([]));
$record = new ReflectionClass(Envelope::class); $invalid = $record->newInstanceWithoutConstructor();
foreach ($record->getProperties(ReflectionProperty::IS_PUBLIC) as $property)
    $property->setValue($invalid, $property->getName() === 'tree' ? $cycle : $property->getValue($valid));
try { envelope($invalid); throw new RuntimeException('Accepted cyclic field'); }
catch (ValueError $e) { if (!str_contains($e->getMessage(), 'Cyclic copied value')) throw $e; }
echo "envelope/cycle=rejected\n";
roundTrip(0); echo "envelope/recovered=0\n";
