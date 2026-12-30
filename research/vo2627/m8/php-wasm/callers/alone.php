<?php

/**
 * One half of the package with the other half not registered at all. The
 * second argument names the half that is there.
 */

declare(strict_types=1);

require __DIR__ . '/Vo.php';
require __DIR__ . '/Check.php';

use Vo\Check;
use Vo\Copies;
use Vo\Package;
use Vo\Views;

$package = new Package($argv[1]);
$present = $argv[2];
$absent = $present === 'copies' ? 'views' : 'copies';
$tree = ['kind' => 'leaf', 'n' => 5];
if ($present === 'copies') {
    Check::same((new Copies($package))->call('tree', $tree), $tree, 'copies work with no Views extension');
} else {
    $views = new Views($package);
    $view = $views->root(Views::TREE, $tree);
    Check::same($views->snapshot($view, 'tree'), $tree, 'Views work with no copies extension');
    $view->close();
    Check::same($views->destroy(), Views::OK, 'the context is destroyed');
}
Check::that(!\function_exists("vo_{$absent}_call"), "the $absent extension is not there");
$message = null;
try {
    $absent === 'copies' ? new Copies($package) : new Views($package);
} catch (\RuntimeException $error) {
    $message = $error->getMessage();
}
Check::that(\is_string($message) && \str_starts_with($message, "Cannot load the $absent extension"), 'asking for the absent half fails with a plain error: ' . \var_export($message, true));
Check::report('alone', ['present' => $present, 'arrived' => $package->loaded[$present]]);
