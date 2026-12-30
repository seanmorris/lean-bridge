<?php

/**
 * The client computes every struct layout itself, from the installed types
 * header and the C rules for wasm32. This caller compares that with what the
 * wasm32 compiler did: each extension reports the size, alignment and field
 * offsets of all carrier types, measured with sizeof and offsetof when it
 * was built. It also checks that every function the installed headers
 * declare can be reached, with the right number of arguments.
 */

declare(strict_types=1);

require __DIR__ . '/Vo.php';
require __DIR__ . '/Check.php';

use Vo\Check;
use Vo\Package;

$package = new Package($argv[1]);
$fields = 0;
$tables = [];
foreach (['copies', 'views'] as $role) {
    $prefix = $package->load($role);
    $measured = \explode("\n", \trim(($prefix . 'layout')()));
    $computed = \explode("\n", \trim($package->schema->rows()));
    // The header defines a type after the types it holds. The extension
    // reports them in the generator's order. Compare them by name.
    \sort($measured);
    \sort($computed);
    Check::same(\count($measured), \count($computed), "the $role extension measured as many types as the header declares");
    foreach ($measured as $index => $row) {
        Check::same($computed[$index], $row, "$role: the computed layout of " . \strtok($row, ' ') . ' is the compiled one');
        if ($role === 'copies') {
            $fields += \substr_count($row, '=');
        }
    }
    $tables[$role] = ($prefix . 'functions')();
}
// Half the x86-64 sizes: every pointer and size_t is four bytes.
$sizes = [];
foreach (['probe_scalar_nat_t' => 16, 'probe_checked_nat_t' => 40, 'probe_tree_t' => 28, 'probe_nested_tree_t' => 36, 'probe_tree_entries_t' => 24] as $name => $size) {
    Check::same($package->schema->type($name)['size'], $size, "$name has $size bytes");
    $sizes[$name] = $size;
}

// Every declared function, and how many arguments C gives it.
$declared = [];
foreach (['probe.h', 'probe-graph.h', 'views.h'] as $header) {
    $text = \file_get_contents($argv[1] . '/include/' . $header);
    \preg_match_all('/^(?:int|uint32_t|size_t|void) (\w+)\(([^;]*)\);$/m', $text, $matches, PREG_SET_ORDER);
    foreach ($matches as [, $name, $list]) {
        // The callback of vo_visit contains a comma of its own.
        $declared[$name] = [$header, \trim($list) === 'void' ? 0 : \count(\explode(',', \preg_replace('/\(\*\w+\)\([^)]*\)/', 'f', $list)))];
    }
}
Check::same(\count($declared), 63, 'the installed headers declare 63 functions');
foreach ($declared as $name => [$header, $count]) {
    $role = $header === 'views.h' ? 'views' : 'copies';
    if ($name === 'vo_visit') {
        Check::that(\function_exists('vo_views_visit'), 'vo_visit has its own entry point, because it takes a callback');
        continue;
    }
    Check::that(isset($tables[$role][$name]), "$name can be called");
    Check::same($tables[$role][$name][0], $count, "$name takes $count arguments");
}
// The table holds nothing else but the identity probe of each library.
Check::same(\array_values(\array_diff(\array_keys($tables['copies'] + $tables['views']), \array_keys($declared))), ['copy_runtime_identity', 'view_runtime_identity'], 'the only other entries are the two identity probes');
Check::refused('a function the package does not have', static fn() => \vo_copies_call('probe_no_such_graph', 1, 2), 'php');
Check::refused('a call with too few arguments', static fn() => \vo_copies_call('probe_tree_graph', 1), 'php');
Check::refused('a numeric string for a number', static fn() => \vo_copies_call('probe_fail_after', '1'), 'php');
Check::refused('a float for a number', static fn() => \vo_copies_call('probe_fail_after', 1.0), 'php');
Check::refused('a read past the end of memory', static fn() => \vo_copies_read(-16, 64), 'php');
Check::refused('a read at address zero', static fn() => \vo_copies_read(0, 1), 'php');
Check::refused('a write past the end of memory', static fn() => \vo_copies_write(-16, \str_repeat('x', 64)), 'php');

Check::report('layout', ['types' => \count($package->schema->names()), 'fields' => $fields, 'functions' => \count($declared), 'sizes' => $sizes]);
