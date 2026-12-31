<?php

/**
 * What happens to the native package when a PHP process leaves in a hurry.
 * Run it as `php -d extension=ffi faults.php PACKAGE_ROOT SCENARIO`. Each
 * scenario is one process, started by the harness, which records how the
 * process ended and the line the shutdown function printed.
 *
 * PHP runs shutdown functions after an uncaught exception, a fatal error and
 * `exit`. The shutdown function here asks the package how many owners it
 * still holds and whether the context can be destroyed. A crash would show
 * as a signal and a missing line.
 *
 * `destroy` 0 means the package let go of everything. `destroy` 7 means a
 * view was still pinned: PHP left a callback by jumping over the package's
 * frame, as the direct FFI controls demonstrate.
 */

declare(strict_types=1);

require __DIR__ . '/Vo.php';

use Vo\Package;
use Vo\Views;

$views = new Views(new Package($argv[1]));
$tree = ['kind' => 'children', 'xs' => [['kind' => 'leaf', 'n' => 7], ['kind' => 'leaf', 'n' => 9]]];
$root = $views->root(Views::TREE, $tree);
$child = $views->child($root, 0);
$note = [];
\register_shutdown_function(static function () use ($views, $tree, &$note): void {
    $before = $views->counts();
    // The context must still answer after whatever ended the script.
    try {
        $probe = $views->root(Views::TREE, $tree);
        $usable = $views->snapshot($probe, 'tree') === $tree;
        $probe->close();
    } catch (\Throwable $error) {
        $usable = \get_class($error);
    }
    echo \json_encode($note + [
        'shutdown' => true, 'ownersHeld' => $before['owners'], 'slotsHeld' => $before['live'],
        'usable' => $usable, 'destroy' => $views->destroy(),
    ]), "\n";
});

switch ($argv[2]) {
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
        // The client carries the error out of the callback and throws it again.
        try {
            $views->visit($root, static function (): void {
                throw new \DomainException('thrown inside a visit');
            });
            echo "after the visit\n";
        } catch (\DomainException) {
            $note = ['caught' => true, 'readableAfter' => $views->snapshot($root, 'tree') === $tree];
        }
        break;
    case 'error-in-callback':
        // An uncaught Error from the callback ends the script, after the package returned.
        $views->visit($root, static function (): void {
            \no_such_function();
        });
        echo "after the visit\n";
        break;
    case 'exit-in-callback':
        // `exit` cannot be caught. The shutdown handler must release the visit.
        $views->visit($root, static function (): void {
            exit(9);
        });
        echo "after the visit\n";
        break;
    case 'memory-in-callback':
        // Neither can running out of memory.
        $views->visit($root, static function (): void {
            \ini_set('memory_limit', '32M');
            $hog = [];
            for (;;) {
                $hog[] = \str_repeat('x', 1 << 20);
            }
        });
        echo "after the visit\n";
        break;
    case 'uncaught-in-callback':
        $views->visit($root, static function (): void {
            throw new \DomainException('uncaught in a visit');
        });
        break;
    case 'nested-exit':
        $views->visit($root, static function () use ($views, $child): void {
            $views->visit($child, static function (): void {
                exit(11);
            });
        });
        break;
    case 'direct-exit':
    case 'direct-memory':
    case 'direct-throw':
        // Historical negative controls only. Bypassing the wrapper exposes
        // PHP user code to the C callback and can strand a native pin.
        $scenario = $argv[2];
        $views->ffi->vo_visit($views->runtime, $root->token, static function () use ($scenario): void {
            if ($scenario === 'direct-exit') {
                exit(9);
            }
            if ($scenario === 'direct-memory') {
                \ini_set('memory_limit', '32M');
                $hog = [];
                for (;;) {
                    $hog[] = \str_repeat('x', 1 << 20);
                }
            }
            throw new \DomainException('unguarded FFI callback');
        }, null);
        break;
    default:
        \fwrite(STDERR, "Unknown scenario\n");
        exit(2);
}
