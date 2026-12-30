<?php

/**
 * Build the Zend extension against one installed package and run its checks.
 *
 *   php zend/run.php ROUTE PACKAGE_ROOT WORK
 *
 * ROUTE is ordinary or reviewed. PACKAGE_ROOT holds lib, include and
 * metadata. WORK is a directory to create things in. PHP_CONFIG names the
 * php-config of the PHP that runs this script, and CC the C compiler.
 * UNLOAD_RUNS sets how often each unload script runs. The default is 100.
 *
 * The sources and the package are copied into an empty directory first.
 * The extension is built three times there: as it is, without its two
 * guards against a longjmp, and without the link flag that keeps PHP from
 * unloading it. Two records are written:
 *
 *   WORK/ROUTE-zend.json      what the extension and the package did. It
 *                             names no version and is the same on every run.
 *   WORK/ROUTE-zend-php.json  the PHP and the compiler used, and how many
 *                             runs ended with a signal at process exit.
 *                             Those counts vary from run to run.
 */

declare(strict_types=1);

[$route, $package, $work] = [$argv[1], \realpath($argv[2]), $argv[3]];
$fail = static function (string $message): never {
    \fwrite(STDERR, "$message\n");
    exit(1);
};
\in_array($route, ['ordinary', 'reviewed'], true) || $fail('ROUTE is ordinary or reviewed');
$package !== false || $fail('PACKAGE_ROOT does not exist');
$root = "$work/$route-zend";
\mkdir("$root/client", 0777, true) || $fail("Cannot create $root");
foreach (['vozend.c', 'build.sh', 'checks.php', 'faults.php', 'unload.php'] as $file) {
    \copy(__DIR__ . "/$file", "$root/client/$file");
}
// The unload script compares the extension with the FFI client's way of loading.
\copy(__DIR__ . '/../ffi/Vo.php', "$root/client/Vo.php");
\passthru('cp -a ' . \escapeshellarg($package) . ' ' . \escapeshellarg("$root/native"), $status);
$status === 0 || $fail('Cannot copy the native package');
$native = "$root/native";
$source = \file_get_contents("$root/client/checks.php");
$weak = \str_replace("declare(strict_types=1);\n", '', $source, $removed);
$removed === 1 || $fail('checks.php has no strict_types line to remove');
\file_put_contents("$root/client/checks-weak.php", $weak);

// Build with warnings as errors. Any compiler output at all fails the run.
$build = static function (string $output, string $settings) use ($root, $native, $fail): void {
    $command = "$settings bash " . \escapeshellarg("$root/client/build.sh") . ' ' . \escapeshellarg($native) . ' ' . \escapeshellarg($output) . ' 2>&1';
    \exec($command, $lines, $status);
    ($status === 0 && $lines === []) || $fail("The build of $output failed or warned:\n" . \implode("\n", $lines));
};
$module = "$root/vozend.so";
$unguarded = "$root/vozend-unguarded.so";
$unloadable = "$root/vozend-unloadable.so";
$build($module, '');
$build($unguarded, 'VOZEND_FLAGS=-DVOZEND_UNGUARDED');
$build($unloadable, 'VOZEND_UNLOADABLE=1');
// What the dynamic section of each module says: the libraries it needs, and
// whether the loader may unload it.
$dynamic = static function (string $file): array {
    $text = (string) \shell_exec('readelf -d ' . \escapeshellarg($file));
    \preg_match_all('/\(NEEDED\)\s+Shared library: \[([^\]]+)\]/', $text, $needed);
    return ['needed' => $needed[1], 'nodelete' => \preg_match('/\(FLAGS_1\).*NODELETE/', $text) === 1];
};

/** Run one PHP process and report how it ended. */
$run = static function (array $settings, string $script, string ...$arguments) use ($root): array {
    $report = "$root/module-report.json";
    @\unlink($report);
    $command = [PHP_BINARY, '-d', 'display_errors=stderr', '-d', 'log_errors=0'];
    foreach ($settings as $setting) {
        \array_push($command, '-d', $setting);
    }
    $process = \proc_open([...$command, "$root/client/$script", ...$arguments], [1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $pipes, $root, ['VOZEND_REPORT' => $report] + \getenv());
    $stdout = \stream_get_contents($pipes[1]);
    $stderr = \stream_get_contents($pipes[2]);
    do {
        $state = \proc_get_status($process);
    } while ($state['running'] && \usleep(1000) === null);
    \proc_close($process);
    $lines = \array_values(\array_filter(\explode("\n", $stdout)));
    return [
        'exit' => $state['signaled'] ? null : $state['exitcode'], 'signal' => $state['signaled'] ? $state['termsig'] : null,
        'report' => $lines === [] ? null : \json_decode(\end($lines), true), 'stderr' => $stderr,
        'module' => \is_file($report) ? \json_decode(\file_get_contents($report), true) : null,
    ];
};
$checked = static function (string $script) use ($run, $module, $fail): array {
    $result = $run(["extension=$module"], $script);
    if ($result['exit'] !== 0 || !\is_array($result['report'])) {
        $fail("$script failed with exit " . \json_encode($result['exit']) . ': ' . \substr($result['stderr'], 0, 600));
    }
    $report = $result['report'];
    unset($report['php']);
    return $report;
};
$strict = $checked('checks.php');
$weak = $checked('checks-weak.php');
// The two typing modes differ in the typed table and in how many calls its rows made.
$differences = \array_keys(\array_filter($strict, static fn(mixed $value, string $key): bool => $weak[$key] !== $value, ARRAY_FILTER_USE_BOTH));
$differences === ['strictCaller', 'typed', 'stats'] || $fail('Strict and weak callers differ in ' . \implode(', ', $differences));

/** One hurried exit: how the process ended, its shutdown line, and the module's own report. */
$fault = static function (string $extension, string $scenario) use ($run, $fail): array {
    $result = $run(["extension=$extension"], 'faults.php', $scenario);
    $result['signal'] === null || $fail("faults $scenario ended with signal {$result['signal']}");
    \is_array($result['report']) || $fail("faults $scenario printed no shutdown line: " . \substr($result['stderr'], 0, 300));
    \is_array($result['module']) || $fail("faults $scenario wrote no module report");
    \preg_match('/Fatal error:\s+(?:Uncaught )?([A-Za-z ]+?)(?: of \d| in |:)/', $result['stderr'], $fatal);
    return ['exit' => $result['exit'], 'fatal' => $fatal[1] ?? null] + $result['report'] + ['module' => $result['module']];
};
$scenarios = [
    'return', 'exit', 'uncaught', 'fatal', 'memory', 'throw-in-callback', 'error-in-callback',
    'exit-in-callback', 'memory-in-callback', 'memory-in-result',
];
$faults = [];
foreach ($scenarios as $scenario) {
    $faults[$scenario] = $fault($module, $scenario);
}
// The control without the guards keeps the nodelete link, so only the guards differ.
$withoutGuards = [];
foreach (['throw-in-callback', 'exit-in-callback', 'memory-in-callback', 'memory-in-result'] as $scenario) {
    $withoutGuards[$scenario] = $fault($unguarded, $scenario);
}

$files = [];
foreach (['include', 'metadata', 'lib'] as $directory) {
    foreach (\scandir("$native/$directory") as $name) {
        if ($name[0] !== '.') {
            $files["$directory/$name"] = \hash_file('sha256', "$native/$directory/$name");
        }
    }
}
$identities = [];
foreach (['probe.h' => 'PROBE_ID', 'views.h' => 'VO_COMPONENT'] as $header => $name) {
    \preg_match('/' . $name . ' "([0-9a-f]+)"/', \file_get_contents("$native/include/$header"), $match);
    $identities[$name] = $match[1];
}
// The module was compiled with the identities of the headers it was built against.
$strict['identity'] === $identities || $fail('The module reports another identity than the installed headers');
$record = [
    'route' => $route, 'identities' => $identities, 'package' => $files,
    'modules' => ['guarded' => $dynamic($module), 'unguarded' => $dynamic($unguarded), 'unloadable' => $dynamic($unloadable)],
    'checks' => ['strict' => $strict, 'weak' => $weak], 'faults' => $faults, 'unguarded' => $withoutGuards,
];
\file_put_contents("$work/$route-zend.json", \json_encode($record, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES) . "\n");

// Unloading. Each script ends normally. Count the runs that a signal ended.
$runs = (int) (\getenv('UNLOAD_RUNS') ?: 100);
$needsFfi = !\extension_loaded('ffi');
$ffi = $needsFfi ? ['extension=ffi'] : [];
$variants = [
    'extension, unloadable, no call' => [["extension=$unloadable"], 'load', null],
    'extension, unloadable, session destroyed' => [["extension=$unloadable"], 'session', null],
    'extension, nodelete, no call' => [["extension=$module"], 'load', null],
    'extension, nodelete, session destroyed' => [["extension=$module"], 'session', null],
    'FFI::cdef with a library path, session destroyed' => [$ffi, 'ffi-path', $native],
    'FFI client, session destroyed' => [$ffi, 'ffi-client', $native],
];
$signals = \array_fill_keys(\array_keys($variants), 0);
// One run of each in turn, so that machine load falls on all of them alike.
for ($pass = 0; $pass < $runs; ++$pass) {
    foreach ($variants as $label => [$settings, $mode, $argument]) {
        $result = $run($settings, 'unload.php', $mode, ...($argument === null ? [] : [$argument]));
        if ($result['signal'] !== null) {
            ++$signals[$label];
        } elseif ($result['exit'] !== 0) {
            $fail("unload $mode failed with exit {$result['exit']}: " . \substr($result['stderr'], 0, 300));
        }
    }
}
$compiler = \strtok((string) \shell_exec(\escapeshellarg(\getenv('CC') ?: 'cc') . ' --version'), "\n");
$builds = [
    'route' => $route, 'php' => PHP_VERSION, 'intSize' => PHP_INT_SIZE, 'threadSafe' => PHP_ZTS, 'compiler' => $compiler,
    'unload' => ['runsEach' => $runs, 'endedWithASignal' => $signals],
];
\file_put_contents("$work/$route-zend-php.json", \json_encode($builds, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES) . "\n");
echo "$route zend ", \json_encode(['checks' => $strict['checks'], 'rejected' => $strict['rejected'], 'rowsThatDiffer' => $strict['rowsThatDiffer'], 'php' => PHP_VERSION, 'unloadSignals' => \array_values($signals)]), "\n";
