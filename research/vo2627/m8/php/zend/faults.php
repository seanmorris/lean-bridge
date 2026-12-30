<?php

/**
 * What the Zend extension leaves behind when a PHP process leaves in a hurry.
 * Run it as `php -d extension=/path/to/vozend.so faults.php SCENARIO`, with
 * VOZEND_REPORT naming a file. Each scenario is one process.
 *
 * The scenarios are the ones the FFI caller runs, so the two can be laid
 * side by side. Nothing here destroys the context. The shutdown function
 * only reports what is held. What PHP's free handlers then did is written
 * by the extension itself when the module shuts down, after the last PHP
 * code has run.
 */

declare(strict_types=1);

use VoZend\Context;

$context = new Context();
$tree = ['kind' => 'children', 'xs' => [['kind' => 'leaf', 'n' => 7], ['kind' => 'leaf', 'n' => 9]]];
$root = $context->tree($tree);
$child = $root->child(0);
$note = [];
\register_shutdown_function(static function () use ($context, $tree, &$note): void {
    $before = $context->counts();
    // The context must still answer after whatever ended the script.
    try {
        $probe = $context->tree($tree);
        $usable = $probe->snapshot() === $tree;
        $probe->close();
    } catch (\Throwable $error) {
        $usable = \get_class($error);
    }
    echo \json_encode($note + ['shutdown' => true, 'ownersHeld' => $before['owners'], 'slotsHeld' => $before['live'], 'usable' => $usable]), "\n";
});

switch ($argv[1]) {
    case 'return':
        // The script ends with an owner and a borrow still open.
        break;
    case 'exit':
        exit(7);
    case 'uncaught':
        throw new \RuntimeException('uncaught in the caller');
    case 'fatal':
        \no_such_function();
        // no break
    case 'memory':
        \ini_set('memory_limit', '32M');
        $hog = [];
        for (;;) {
            $hog[] = \str_repeat('x', 1 << 20);
        }
        // no break
    case 'throw-in-callback':
        try {
            $root->visit(static function (): void {
                throw new \DomainException('thrown inside a visit');
            });
            echo "after the visit\n";
        } catch (\DomainException) {
            $note = ['caught' => true, 'readableAfter' => $root->snapshot() === $tree];
        }
        break;
    case 'error-in-callback':
        $root->visit(static function (): void {
            \no_such_function();
        });
        echo "after the visit\n";
        break;
    case 'exit-in-callback':
        // `exit` is a pending exception when the callback returns to the extension.
        $root->visit(static function (): void {
            exit(9);
        });
        echo "after the visit\n";
        break;
    case 'memory-in-callback':
        // A memory limit is a longjmp. The extension holds it until the package has returned.
        $root->visit(static function (): void {
            \ini_set('memory_limit', '32M');
            $hog = [];
            for (;;) {
                $hog[] = \str_repeat('x', 1 << 20);
            }
        });
        echo "after the visit\n";
        break;
    case 'memory-in-result':
        // The package returns 60,000 leaves. PHP runs out of memory while the
        // extension turns them into arrays, and the result must still be released.
        $wide = ['kind' => 'children', 'xs' => \array_fill(0, 60000, ['kind' => 'leaf', 'n' => '18446744073709551616'])];
        \ini_set('memory_limit', (string) (\memory_get_usage(true) + 12 * 1048576));
        \vozend_tree($wide);
        echo "after the copy\n";
        break;
    default:
        \fwrite(STDERR, "Unknown scenario\n");
        exit(2);
}
