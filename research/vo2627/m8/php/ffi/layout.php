<?php

/**
 * A source check on the declarations the client reads from the headers.
 * Run it as `php -d extension=ffi layout.php PACKAGE_ROOT`.
 *
 * The package ships `metadata/sizes.txt`: the size, alignment and field
 * offsets its C compiler measured for every graph type. This compares each
 * row with what FFI computes from the installed headers, so a header that
 * FFI read differently from the C compiler cannot pass unnoticed.
 */

declare(strict_types=1);

require __DIR__ . '/Vo.php';
require __DIR__ . '/Check.php';

use Vo\Check;
use Vo\Package;

$package = new Package($argv[1]);
$rows = \array_filter(\explode("\n", \file_get_contents($argv[1] . '/metadata/sizes.txt')));
$fields = 0;
foreach ($rows as $row) {
    $parts = \explode(' ', $row);
    [$name, $size, $alignment] = $parts;
    $type = $package->type($name);
    Check::same($type->getSize(), (int) $size, "$name has the measured size");
    Check::same($type->getAlignment(), (int) $alignment, "$name has the measured alignment");
    foreach (\array_slice($parts, 3) as $entry) {
        [$path, $offset] = \explode('=', $entry);
        // A path such as cases.leaf.n walks into the union and its case.
        $current = $type;
        $total = 0;
        foreach (\explode('.', $path) as $step) {
            $total += $current->getStructFieldOffset($step);
            $current = $current->getStructFieldType($step);
        }
        Check::same($total, (int) $offset, "$name.$path is at the measured offset");
        ++$fields;
    }
}
// FFI binds every declared function when it loads, so a successful load means
// each one resolved. The control: one more declaration, absent from the
// libraries, must make the same load fail.
[$code] = Package::declarations($argv[1] . '/include');
$functions = \preg_match_all('/^(?:uint32_t|int|size_t|void) \w+\(/m', $code);
try {
    \FFI::cdef($code . "\nint vo_no_such_function(void);");
    $strict = false;
} catch (\FFI\Exception) {
    $strict = true;
}
Check::that($strict, 'FFI refuses a declared function the libraries do not have');
Check::report('layout', ['types' => \count($rows), 'fields' => $fields, 'functions' => $functions]);
