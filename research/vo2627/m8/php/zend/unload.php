<?php

/**
 * Scripts for the unload measurement. Run as `php unload.php MODE ...`.
 *
 * PHP unloads an extension's library when the process shuts down, and FFI
 * unloads a library it opened by path when its FFI object is freed. The
 * Lean runtime keeps a thread, so an unload can unmap code that thread is
 * still running. Each mode is a script that ends normally. The harness
 * runs it many times and counts the runs that ended with a signal.
 *
 *   load              the extension is loaded and the script calls nothing
 *   session           the extension opens a context, reads, and destroys it
 *   ffi-path ROOT     FFI::cdef with a library path opens and destroys a context
 *   ffi-client ROOT   the FFI client of this directory does the same
 */

declare(strict_types=1);

$tree = ['kind' => 'leaf', 'n' => 7];
switch ($argv[1]) {
    case 'load':
        break;
    case 'session':
        $context = new VoZend\Context();
        $view = $context->tree($tree);
        $read = $view->snapshot() === $tree;
        $view->close();
        // The session is gone before the process starts to shut down.
        ($read && $context->destroy() === 0 && \vozend_live() === 0) || exit(3);
        break;
    case 'ffi-path':
        require __DIR__ . '/Vo.php';
        [$code, $constants] = Vo\Package::declarations($argv[2] . '/include');
        $isFunction = static fn(string $line): bool => \preg_match('/^(?!typedef)[A-Za-z_][\w \*]*?\b\w+\([^;{]*\);/', $line) === 1;
        $lines = \explode("\n", $code);
        $types = \array_filter($lines, static fn(string $line): bool => !$isFunction($line));
        $functions = \array_filter($lines, static fn(string $line): bool => $isFunction($line) && \preg_match('/\bvo_\w+\(/', $line) === 1);
        // PHP owns this library handle and closes it when $ffi is freed.
        $ffi = \FFI::cdef(\implode("\n", [...$types, ...$functions]), $argv[2] . '/lib/libvo_views.so');
        $holder = $ffi->new('vo_runtime *');
        $ffi->vo_open(1, $constants['VO_COMPONENT'], \FFI::addr($holder)) === 0 || exit(3);
        $ffi->vo_destroy(\FFI::addr($holder)) === 0 || exit(3);
        break;
    case 'ffi-client':
        require __DIR__ . '/Vo.php';
        // The client opens the libraries through libdl and never closes them.
        $views = new Vo\Views(new Vo\Package($argv[2]));
        $view = $views->root(Vo\Views::TREE, $tree);
        $read = $views->snapshot($view, 'tree') === $tree;
        $view->close();
        ($read && $views->destroy() === 0) || exit(3);
        break;
    default:
        \fwrite(STDERR, "Unknown mode\n");
        exit(2);
}
