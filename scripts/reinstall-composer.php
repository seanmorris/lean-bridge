<?php
declare(strict_types=1);
// Standalone consumer. The inputs are two public callers, a request and two Composer ZIPs.
function requireSame($actual, $expected, string $where): void {
    if ($actual !== $expected) throw new RuntimeException($where);
}
function readJson(string $file): array {
    return json_decode(file_get_contents($file), true, flags: JSON_THROW_ON_ERROR);
}
function runTool(array $command, string $dir, array $env): string {
    $err = $dir . '/tool.stderr';
    $p = proc_open($command, [0 => ['file', '/dev/null', 'r'], 1 => ['pipe', 'w'], 2 => ['file', $err, 'w']], $pipes, $dir, $env);
    if (!is_resource($p)) throw new RuntimeException('Cannot start tool');
    $out = stream_get_contents($pipes[1]); fclose($pipes[1]);
    $stderr = file_get_contents_after_exit($p, $err); unlink($err);
    if ($command[0] === PHP_BINARY && $command[1] !== '/usr/bin/composer') requireSame($stderr, '', 'unexpected PHP diagnostic');
    return $out;
}
function file_get_contents_after_exit($process, string $path): string {
    $exit = proc_close($process); $message = file_get_contents($path);
    if ($exit !== 0) throw new RuntimeException("Tool exit $exit: " . $message);
    return $message;
}
$base = getcwd(); $input = readJson('input.json'); $name = $input['name']; $version = $input['version'];
$env = ['PATH' => '/unavailable', 'COMPOSER_HOME' => "$base/home", 'COMPOSER_CACHE_DIR' => "$base/cache",
    'COMPOSER_ALLOW_SUPERUSER' => '1', 'COMPOSER_DISABLE_NETWORK' => '1', 'COMPOSER_NO_INTERACTION' => '1'];
foreach (['home', 'cache', 'app'] as $dir) if (!mkdir($dir)) throw new RuntimeException($dir);
$zip = new ZipArchive(); requireSame($zip->open('component.zip'), true, 'open ZIP');
$component = json_decode($zip->getFromName('composer.json'), true, flags: JSON_THROW_ON_ERROR); $zip->close();
requireSame($component['name'], $name, 'component'); requireSame($component['version'], $version, 'version');
$brick = $input['brick']; $parts = []; $sources = [];
$workers = ($input['application'] ?? null) === 'workers';
$dials = ($input['application'] ?? null) === 'dials';
$station = ($input['application'] ?? null) === 'station';
$archives = [[$component, 'component.zip', $input['archive']], [$brick, 'brick.zip', $input['brickSha256']]];
if ($workers) {
    foreach ($input['scheduler'] as $s) $archives[] = [$s['package'], $s['file'], $s['sha256']];
}
foreach ($archives as [$pkg, $file, $digest]) {
    requireSame(hash_file('sha256', $file), $digest, 'archive digest');
    $pkg['dist'] = ['type' => 'zip', 'url' => 'file://' . $base . '/' . $file, 'shasum' => sha1_file($file)];
    $parts[] = ['type' => 'package', 'package' => $pkg];
    $sources[$pkg['name']] = $pkg;
}
$manifest = ['require' => [$name => $version], 'config' => ['allow-plugins' => false],
    'repositories' => [['packagist.org' => false], ...$parts]];
file_put_contents('app/composer.json', json_encode($manifest, JSON_THROW_ON_ERROR));
$cmd = [PHP_BINARY, '/usr/bin/composer', '--no-plugins', '--no-scripts', '--no-interaction', 'install', '--no-dev'];
runTool($cmd, "$base/app", $env); $lock = hash_file('sha256', 'app/composer.lock'); runTool($cmd, "$base/app", $env);
requireSame(hash_file('sha256', 'app/composer.lock'), $lock, 'lock changed');
$resolved = [$name => $version, 'brick/math' => '1.0.0'];
if ($workers) $resolved += ['amphp/amp' => 'v3.1.3', 'revolt/event-loop' => 'v1.1.0'];
ksort($resolved);
foreach (['app/composer.lock', 'app/vendor/composer/installed.json'] as $file) {
    $seen = [];
    foreach (readJson($file)['packages'] as $p) {
        $seen[$p['name']] = $p['version']; $source = $sources[$p['name']];
        requireSame($p['dist'], $source['dist'], 'resolved ZIP'); requireSame($p['require'], $source['require'], 'transitive requirements');
    }
    ksort($seen); requireSame($seen, $resolved, 'incorrect resolution');
}
$application = $input['application'] ?? null;
if ($application !== null) {
    $packages = ['subtype' => 'lean-bridge/callbacksubtypes', 'fin' => 'lean-bridge/reviewedcallbacks',
        'owned-full' => 'leanbridge/owned-checked-records', 'owned-result-only' => 'leanbridge/owned-checked-records-result-only',
        'envelope-original' => 'lean-bridge/recursive', 'envelope-boundary' => 'lean-bridge/recursive',
        'workers' => 'lean-bridge/workshop', 'station' => 'lean-bridge/workshop', 'dials' => 'example/dials', 'direct-subtype-original' => 'example/structuralsubtypes',
        'ticket' => 'example/tariff-quotes',
        'direct-subtype-boundary' => 'example/structuralsubtypes', 'option-fin-valid' => 'lean-bridge/finreplies',
        'option-fin-bounds' => 'lean-bridge/finreplies',
        'proof-original' => 'example/directprooferasure', 'proof-boundary' => 'example/directprooferasure',
        'direct-fin-original' => 'lean-bridge-fixtures/native-fin', 'direct-fin-boundary' => 'lean-bridge-fixtures/native-fin'];
    foreach (['defaults' => 'optionalparameters', 'dependent' => 'dependentfin', 'specializations' => 'specialized'] as $suite => $componentName)
        foreach (['original', 'boundary'] as $caller) $packages["signature-$suite-$caller"] = "example/$componentName";
    requireSame($packages[$application] ?? null, $name, 'incorrect application component');
}
$clients = match ($application) {
    'workers', 'station' => ['client.php'],
    'dials' => ['original.php', 'boundary.php'],
    'ticket' => ['tariff-application.php', 'tariff-application-observer.php', 'fields.php'],
    null => ['weak.php', 'strict.php', 'request.json'],
    default => ['weak.php', 'strict.php'],
};
foreach ($clients as $f) rename($f, "app/$f");
foreach ($archives as [, $file]) unlink($file);
if ($dials) {
    if (!mkdir('app/installed')) throw new RuntimeException('installed prefix');
    foreach (['vendor', 'composer.json', 'composer.lock'] as $file) rename("app/$file", "app/installed/$file");
}
$observations = [];
foreach (['installed' => 'app', 'relocated' => 'moved'] as $phase => $dir) {
    if ($phase === 'relocated') { rename('app', 'moved'); requireSame(file_exists('app'), false, 'original app remains'); }
    $root = realpath($dir . ($dials ? '/installed' : '') . "/vendor/$name"); $receipt = "$root/lean-bridge/package-receipt.json";
    requireSame(hash_file('sha256', $receipt), $input['inner'], 'installed receipt');
    foreach (readJson($receipt)['files'] as $path => $id) {
        requireSame(filesize("$root/$path"), $id['bytes'], $path); requireSame(hash_file('sha256', "$root/$path"), $id['sha256'], $path);
    }
    if ($application === 'ticket') {
        $options = [PHP_BINARY, '-d', 'ffi.enable=1', '-d', 'display_errors=stderr'];
        $clean = ['PATH' => '/unavailable', 'LEAN_NUM_THREADS' => '1'];
        $out = runTool([...$options, 'tariff-application-observer.php'], "$base/$dir", $clean);
        $observations[$phase] = [
            'exchange' => json_decode($out, true, flags: JSON_THROW_ON_ERROR),
            'fields' => runTool([...$options, 'fields.php'], "$base/$dir", $clean),
            'sources' => array_map(static fn($f) => hash_file('sha256', "$dir/$f"), $clients),
        ];
        continue;
    }
    if ($dials) {
        requireSame(runTool([PHP_BINARY, '-n', '-r', "printf('%d,%d', PHP_ZTS, function_exists('pcntl_fork'));"], "$base/$dir", ['PATH' => '/unavailable']), '0,1', 'NTS and actual fork required');
        foreach (['iterate' => 'original', 'shutdown' => 'original', 'boundary' => 'boundary'] as $mode => $client) {
            requireSame(hash_file('sha256', "$dir/$client.php"), $input['sources'][$client], 'public caller source');
            file_put_contents("$dir/state", 'open'); $prefix = "$base/$dir/native-$mode-log";
            $out = runTool([PHP_BINARY, '-n', '-d', 'extension=ffi', '-d', 'ffi.enable=1', "$client.php", $mode], "$base/$dir",
                ['PATH' => '/unavailable', 'HOME' => "$base/$dir", 'LANG' => 'C.UTF-8', 'TMPDIR' => "$base/$dir", 'LEAN_NUM_THREADS' => '1', 'LD_DEBUG' => 'libs', 'LD_DEBUG_OUTPUT' => $prefix]);
            requireSame(file_get_contents("$dir/state"), 'closed', 'compiled finalizer did not close');
            $selected = [];
            foreach (glob("$prefix.*") as $trace) {
                preg_match_all('/calling init: (.+?)\s*$/m', file_get_contents($trace), $paths);
                foreach ($paths[1] as $path) {
                    $lib = basename($path);
                    if (!array_key_exists($lib, $input['libraries'])) continue;
                    $actual = realpath($path);
                    requireSame($actual, "$root/native/linux-x64/$lib", 'wrong Dials provider: ' . $lib);
                    $selected[$lib] = hash_file('sha256', $actual);
                }
                unlink($trace);
            }
            ksort($selected); $want = $input['libraries']; ksort($want); requireSame($selected, $want, 'loaded PHP iterator libraries');
            $observations[$phase][$mode] = ['source' => hash_file('sha256', "$dir/$client.php"), 'stdout' => $out, 'state' => 'closed', 'libraries' => $selected,
                'api' => hash_file('sha256', "$root/src/Api.php"), 'receipt' => hash_file('sha256', $receipt)];
        }
        continue;
    }
    if ($workers || $station) {
        requireSame(hash_file('sha256', "$dir/client.php"), $input['caller'], 'original public client source');
        $prefix = "$base/$dir/native-log";
        $out = runTool([PHP_BINARY, '-n', '-d', 'extension=ffi', '-d', 'ffi.enable=1', 'client.php', ...($station ? ["$base/$dir/vendor/autoload.php"] : [])], "$base/$dir",
            ['PATH' => '/unavailable', 'LANG' => 'C.UTF-8', 'TMPDIR' => "$base/$dir", 'LEAN_NUM_THREADS' => '1', 'LD_DEBUG' => 'libs', 'LD_DEBUG_OUTPUT' => $prefix]);
        $selected = [];
        foreach (glob("$prefix.*") as $trace) {
            preg_match_all('/calling init: (.+?)\s*$/m', file_get_contents($trace), $paths);
            foreach ($paths[1] as $path) {
                $lib = basename($path);
                if (!array_key_exists($lib, $input['libraries'])) continue;
                $actual = realpath($path);
                requireSame($actual, "$root/native/linux-x64/$lib", 'wrong provider: ' . $lib);
                $selected[$lib] = hash_file('sha256', $actual);
            }
            unlink($trace);
        }
        ksort($selected); $want = $input['libraries']; ksort($want); requireSame($selected, $want, 'loaded PHP worker libraries: ' . implode(', ', array_keys($selected)));
        $observations[$phase] = [...($station ? ['stdout' => $out, 'caller' => hash_file('sha256', "$dir/client.php")] : ['result' => json_decode($out, true, flags: JSON_THROW_ON_ERROR)]), 'libraries' => $selected,
            'api' => hash_file('sha256', "$root/src/Api.php"), 'receipt' => hash_file('sha256', $receipt)];
        continue;
    }
    foreach (['weak', 'strict'] as $mode) {
        $executionEnv = ['PATH' => '/unavailable'];
        if ($application === 'envelope-original' || $application === 'envelope-boundary') $executionEnv['LEAN_BRIDGE_NATIVE_ROOT'] = '/unavailable/runtime';
        $out = runTool([PHP_BINARY, '-d', 'ffi.enable=1', "$mode.php"], "$base/$dir", $executionEnv);
        if ($application !== null) {
            $lib = readJson("$root/lean-bridge/component/native-component.json")['library'];
            requireSame(basename($lib), $lib, 'native component path');
            $observations[$phase][$mode] = ['stdout' => $out, 'api' => hash_file('sha256', "$root/src/Api.php"),
                'component' => hash_file('sha256', "$root/native/linux-x64/$lib")];
            continue;
        }
        $o = json_decode($out, true, flags: JSON_THROW_ON_ERROR);
        if (isset($o['api'])) { requireSame($o['api'], "$root/src/Api.php", 'loaded API'); $o['api'] = 'src/Api.php'; }
        if (isset($o['libraries'])) {
            $libs = []; foreach ($o['libraries'] as $path => $hash) {
                if (!str_starts_with($path, $root . '/')) throw new RuntimeException('library outside installed package');
                $libs[substr($path, strlen($root) + 1)] = $hash;
            }
            $o['libraries'] = $libs;
        }
        $observations[$phase][$mode] = $o;
    }
}
echo json_encode(['direct' => $manifest['require'], 'resolved' => $resolved, 'php' => PHP_VERSION,
    'phpSha256' => hash_file('sha256', PHP_BINARY), 'composerSha256' => hash_file('sha256', '/usr/bin/composer'),
    'observations' => $observations], JSON_THROW_ON_ERROR), "\n";
