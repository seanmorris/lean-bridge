<?php

/**
 * Install the PHP FFI client beside one native package and run every caller.
 *
 *   php run.php ROUTE PACKAGE_ROOT WORK [OTHER_PHP]
 *
 * ROUTE is ordinary or reviewed. PACKAGE_ROOT holds lib, include and
 * metadata. WORK is a directory to create things in. OTHER_PHP is a second
 * PHP executable, to repeat everything on another PHP version.
 *
 * The client and the package are copied into an empty consumer directory
 * first, so nothing is read from where it was built. Each caller runs as
 * its own process. Two records are written:
 *
 *   WORK/ROUTE.json      what the package and the client did. It names no
 *                        PHP version and is the same on every run.
 *   WORK/ROUTE-php.json  the PHP builds used and their stack limits.
 */

declare(strict_types=1);

[$route, $package, $work] = [$argv[1], \realpath($argv[2]), $argv[3]];
$other = $argv[4] ?? null;
$fail = static function (string $message): never {
    \fwrite(STDERR, "$message\n");
    exit(1);
};
\in_array($route, ['ordinary', 'reviewed'], true) || $fail('ROUTE is ordinary or reviewed');
$package !== false || $fail('PACKAGE_ROOT does not exist');
$root = "$work/$route";
\mkdir("$root/client", 0777, true) || $fail("Cannot create $root");
foreach (\glob(__DIR__ . '/ffi/*.php') as $file) {
    \copy($file, "$root/client/" . \basename($file));
}
// Keep the link to the shared Lean library as the package ships it.
\passthru('cp -a ' . \escapeshellarg($package) . ' ' . \escapeshellarg("$root/native"), $status);
$status === 0 || $fail('Cannot copy the native package');
$native = "$root/native";
// The same callers without the strict_types line are the weak-mode callers.
$suites = ['copies', 'dictionaries', 'views'];
foreach ($suites as $suite) {
    $source = \file_get_contents("$root/client/$suite.php");
    $weak = \str_replace("declare(strict_types=1);\n", '', $source, $removed);
    $removed === 1 || $fail("$suite.php has no strict_types line to remove");
    \file_put_contents("$root/client/$suite-weak.php", $weak);
}

/** Run one PHP process and report how it ended. */
$run = static function (string $php, array $settings, string $script, string ...$arguments) use ($root): array {
    static $needsFfi = [];
    $needsFfi[$php] ??= \trim((string) \shell_exec(\escapeshellarg($php) . ' -r ' . \escapeshellarg('echo extension_loaded("ffi") ? 0 : 1;'))) === '1';
    $command = [$php, '-d', 'display_errors=stderr', '-d', 'log_errors=0'];
    if ($needsFfi[$php] && !\in_array('no-ffi', $settings, true)) {
        \array_push($command, '-d', 'extension=ffi');
    }
    foreach (\array_diff($settings, ['no-ffi']) as $setting) {
        \array_push($command, '-d', $setting);
    }
    $process = \proc_open([...$command, "$root/client/$script", ...$arguments], [1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $pipes, $root);
    $stdout = \stream_get_contents($pipes[1]);
    $stderr = \stream_get_contents($pipes[2]);
    // Both pipes are at their end, so the process is finishing. Ask how it ended before closing it.
    do {
        $state = \proc_get_status($process);
    } while ($state['running'] && \usleep(1000) === null);
    \proc_close($process);
    $lines = \array_values(\array_filter(\explode("\n", $stdout)));
    $last = $lines === [] ? null : \json_decode(\end($lines), true);
    return ['exit' => $state['signaled'] ? null : $state['exitcode'], 'signal' => $state['signaled'] ? $state['termsig'] : null, 'report' => $last, 'stderr' => $stderr];
};
$passed = static function (array $result, string $label) use ($fail): array {
    if ($result['exit'] !== 0 || !\is_array($result['report'])) {
        $fail("$label failed with exit {$result['exit']}: " . \substr($result['stderr'], 0, 600));
    }
    $report = $result['report'];
    unset($report['php']);
    return $report;
};
$versionOf = static fn(string $php): string => \trim((string) \shell_exec(\escapeshellarg($php) . ' -r ' . \escapeshellarg('echo PHP_VERSION;')));
/** Every suite, in both typing modes, and what a hurried exit leaves behind. */
$observe = static function (string $php) use ($run, $passed, $fail, $suites, $native): array {
    $seen = ['layout' => $passed($run($php, [], 'layout.php', $native), 'layout'), 'suites' => [], 'faults' => []];
    foreach ($suites as $suite) {
        $strict = $passed($run($php, [], "$suite.php", $native), "$suite strict");
        $weak = $passed($run($php, [], "$suite-weak.php", $native), "$suite weak");
        // The two typing modes may differ only in what the caller's own typed function did.
        $differences = \array_keys(\array_filter($strict, static fn(mixed $value, string $key): bool => $weak[$key] !== $value, ARRAY_FILTER_USE_BOTH));
        $differences === ['typedCallerWithInt'] || $fail("$suite: strict and weak callers differ in " . \implode(', ', $differences));
        [$strict['typedCallerWithInt'], $weak['typedCallerWithInt']] === ['refused', 'coerced'] || $fail("$suite: unexpected typing probe");
        $seen['suites'][$suite] = ['strict' => $strict, 'weak' => $weak];
    }
    $scenarios = [
        'return', 'exit', 'uncaught', 'fatal', 'memory', 'throw-in-callback', 'error-in-callback',
        'exit-in-callback', 'memory-in-callback', 'uncaught-in-callback', 'nested-exit',
        'direct-exit', 'direct-memory', 'direct-throw',
    ];
    foreach ($scenarios as $scenario) {
        $result = $run($php, [], 'faults.php', $native, $scenario);
        $result['signal'] === null || $fail("faults $scenario ended with signal {$result['signal']}");
        \is_array($result['report']) || $fail("faults $scenario printed no shutdown line: " . \substr($result['stderr'], 0, 300));
        \preg_match('/Fatal error:\s+(?:Uncaught )?([A-Za-z ]+?)(?: of \d| in |:)/', $result['stderr'], $fatal);
        $seen['faults'][$scenario] = ['exit' => $result['exit'], 'fatal' => $fatal[1] ?? null] + $result['report'];
    }
    return $seen;
};

$identities = [];
foreach (['probe.h' => 'PROBE_ID', 'views.h' => 'VO_COMPONENT'] as $header => $name) {
    \preg_match('/' . $name . ' "([0-9a-f]+)"/', \file_get_contents("$native/include/$header"), $match);
    $identities[$name] = $match[1];
}
// The digest of every installed file, the C headers the client reads among them.
$files = [];
foreach (['include', 'metadata', 'lib'] as $directory) {
    foreach (\scandir("$native/$directory") as $name) {
        if ($name[0] !== '.') {
            $files["$directory/$name"] = \hash_file('sha256', "$native/$directory/$name");
        }
    }
}
$php = PHP_BINARY;
$seen = $observe($php);
// Reverse the order in each caller. Change only the constructor argument.
// Each invocation starts a new PHP process, including every shutdown control.
foreach (\glob("$root/client/*.php") as $file) {
    $name = \basename($file);
    if (\in_array($name, ['Check.php', 'Vo.php', 'measure.php'], true)) {
        continue;
    }
    $source = \str_replace('new Package($argv[1])', 'new Package($argv[1], true)', \file_get_contents($file), $changed);
    $changed === 1 || $fail("No single package constructor in $name");
    \file_put_contents("$file.forward", \file_get_contents($file));
    \file_put_contents($file, $source);
}
$reverse = $observe($php);
$reverse === $seen || $fail('Reversed library order changed the results');
if ($other !== null) {
    $observe($other) === $seen || $fail('Reversed library order changed the second interpreter');
}
foreach (\glob("$root/client/*.forward") as $file) {
    \rename($file, \substr($file, 0, -8));
}
$record = ['route' => $route, 'identities' => $identities, 'package' => $files,
    'orders' => ['copies,views', 'views,copies'], 'client' => \hash_file('sha256', "$root/client/Vo.php")] + $seen;
\file_put_contents("$work/$route.json", \json_encode($record, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES) . "\n");

// The PHP builds, and their stack limits with the package underneath.
$ended = static function (array $result): array {
    if (\is_array($result['report'])) {
        return ['exit' => $result['exit']] + $result['report'];
    }
    if ($result['signal'] !== null) {
        return ['exit' => null, 'ended' => 'signal ' . $result['signal']];
    }
    return ['exit' => $result['exit'], 'ended' => \str_contains($result['stderr'], 'Maximum call stack size') ? 'PHP stack check' : 'no output'];
};
$stack = ['main' => $ended($run($php, [], 'stack.php', $native, 'main')), 'far' => $ended($run($php, [], 'stack.php', $native, 'far'))];
foreach (['2M', '512K', '256K', '128K', '64K'] as $size) {
    $stack['fiber'][$size] = $ended($run($php, ["fiber.stack_size=$size"], 'stack.php', $native, 'fiber'));
}
foreach (['512K', '256K'] as $size) {
    $stack['plainPhpDeepArray'][$size] = $ended($run($php, ['no-ffi', "fiber.stack_size=$size"], 'stack.php', $native, 'plain'));
}
$builds = ['route' => $route, 'php' => PHP_VERSION, 'intSize' => PHP_INT_SIZE, 'threadSafe' => PHP_ZTS, 'stack' => $stack];
if ($other !== null) {
    // A second PHP version must observe exactly what the first one did.
    $again = $observe($other);
    $again === $seen || $fail('PHP ' . $versionOf($other) . ' observed something else');
    $builds['sameOn'] = $versionOf($other);
}
\file_put_contents("$work/$route-php.json", \json_encode($builds, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES) . "\n");
$totals = ['checks' => 0, 'rejected' => 0];
foreach ($record['suites'] as $pair) {
    $totals['checks'] += $pair['strict']['checks'];
    $totals['rejected'] += $pair['strict']['rejected'];
}
echo "$route ", \json_encode($totals + ['php' => PHP_VERSION, 'sameOn' => $builds['sameOn'] ?? null]), "\n";
