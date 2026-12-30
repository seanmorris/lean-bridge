<?php

/**
 * What the package holds when a visit block ends abruptly inside PHP-Wasm.
 * The harness starts a new PHP-Wasm instance for each scenario, named by
 * the second argument, and afterwards runs after.php in the same instance.
 *
 * The package's memory outlives a PHP request here. This caller first prints
 * two addresses: the holder of the context pointer, and a witness block it
 * never frees. When PHP destroys the client's Views object, the client
 * writes there what it found and whether the package let the context go.
 * after.php reads both, even when this request has ended.
 */

declare(strict_types=1);

require __DIR__ . '/Vo.php';

use Vo\Copies;
use Vo\Package;
use Vo\Views;

$package = new Package($argv[1]);
$views = new Views($package);
$tree = ['kind' => 'children', 'xs' => [['kind' => 'leaf', 'n' => 7], ['kind' => 'leaf', 'n' => 9]]];
$root = $views->root(Views::TREE, $tree);
$child = $views->child($root, 0);
$say = static function (array $line): void {
    echo \json_encode($line), "\n";
};
$views->witness = $package->alloc(12);
$say(['holder' => $views->holder(), 'witness' => $views->witness, 'owners' => $views->counts()['owners'], 'slots' => $views->counts()['live']]);
$readable = static fn(): bool => $views->snapshot($root, 'tree') === $tree && $views->snapshot($child, 'tree') === $tree['xs'][0];
$inside = static function () use ($say, $views): void {
    // While a block runs the package refuses to destroy the context.
    $say(['inside' => true, 'destroyWhileVisiting' => $views->destroy()]);
};

switch ($argv[2]) {
    case 'return':
        // The script ends with an owner and a borrow still open.
        break;
    case 'closed':
        // The script closes what it opened and destroys the context.
        $child->close();
        $root->close();
        $say(['destroy' => $views->destroy()]);
        break;
    case 'throw-in-block':
        try {
            $views->visit($root, static function () use ($inside): void {
                $inside();
                throw new \DomainException('thrown inside a visit');
            });
            $caught = null;
        } catch (\DomainException $error) {
            $caught = $error->getMessage();
        }
        $say(['caught' => $caught, 'readableAfter' => $readable()]);
        break;
    case 'uncaught-in-block':
        $views->visit($root, static function () use ($inside): void {
            $inside();
            throw new \DomainException('thrown inside a visit and caught by nobody');
        });
        break;
    case 'exit-in-block':
    case 'exit-in-block-unguarded':
        $block = static function () use ($inside): void {
            $inside();
            exit(9);
        };
        $argv[2] === 'exit-in-block' ? $views->visit($root, $block) : $views->visitUnguarded($root, $block);
        break;
    case 'fatal-in-block':
    case 'fatal-in-block-unguarded':
        // Declaring a function twice is a fatal error, which no PHP code can catch.
        $block = static function () use ($inside): void {
            $inside();
            eval('function vo_declared_twice() {} function vo_declared_twice() {}');
        };
        $argv[2] === 'fatal-in-block' ? $views->visit($root, $block) : $views->visitUnguarded($root, $block);
        break;
    case 'load-in-block':
        // The copies extension is registered for dl() and not yet loaded.
        $views->visit($root, static function () use ($inside, $package, $say, $tree): void {
            $inside();
            $copies = new Copies($package);
            $say(['loadedInside' => $package->loaded['copies'], 'copiedInside' => $copies->call('tree', $tree) === $tree]);
        });
        $say(['readableAfter' => $readable()]);
        break;
    case 'recursion-in-block':
        $views->visit($root, static function () use ($inside): void {
            $inside();
            $deeper = static function (int $depth) use (&$deeper): int {
                return $deeper($depth + 1) + 1;
            };
            $deeper(0);
        });
        break;
    default:
        $say(['unknown' => $argv[2]]);
        exit(2);
}
$say(['finished' => true]);
