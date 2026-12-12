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
$brick = $input['brick']; $parts = [];
foreach ([[$component, 'component.zip', $input['archive']], [$brick, 'brick.zip', $input['brickSha256']]] as [$pkg, $file, $digest]) {
    requireSame(hash_file('sha256', $file), $digest, 'archive digest');
    $pkg['dist'] = ['type' => 'zip', 'url' => 'file://' . $base . '/' . $file, 'shasum' => sha1_file($file)];
    $parts[] = ['type' => 'package', 'package' => $pkg];
}
$manifest = ['require' => [$name => $version], 'config' => ['allow-plugins' => false],
    'repositories' => [['packagist.org' => false], ...$parts]];
file_put_contents('app/composer.json', json_encode($manifest, JSON_THROW_ON_ERROR));
$cmd = [PHP_BINARY, '/usr/bin/composer', '--no-plugins', '--no-scripts', '--no-interaction', 'install', '--no-dev'];
runTool($cmd, "$base/app", $env); $lock = hash_file('sha256', 'app/composer.lock'); runTool($cmd, "$base/app", $env);
requireSame(hash_file('sha256', 'app/composer.lock'), $lock, 'lock changed');
$resolved = [$name => $version, 'brick/math' => '1.0.0']; ksort($resolved);
foreach (['app/composer.lock', 'app/vendor/composer/installed.json'] as $file) {
    $seen = [];
    foreach (readJson($file)['packages'] as $p) {
        $seen[$p['name']] = $p['version']; $source = $parts[$p['name'] === $name ? 0 : 1]['package'];
        requireSame($p['dist'], $source['dist'], 'resolved ZIP'); requireSame($p['require'], $source['require'], 'transitive requirements');
    }
    ksort($seen); requireSame($seen, $resolved, 'incorrect resolution');
}
$application = $input['application'] ?? null;
if ($application !== null) {
    $packages = ['subtype' => 'lean-bridge/callbacksubtypes', 'fin' => 'lean-bridge/reviewedcallbacks',
        'owned-full' => 'leanbridge/owned-checked-records', 'owned-result-only' => 'leanbridge/owned-checked-records-result-only'];
    requireSame($packages[$application] ?? null, $name, 'incorrect application component');
}
foreach ($application === null ? ['weak.php', 'strict.php', 'request.json'] : ['weak.php', 'strict.php'] as $f) rename($f, "app/$f");
unlink('component.zip'); unlink('brick.zip');
$observations = [];
foreach (['installed' => 'app', 'relocated' => 'moved'] as $phase => $dir) {
    if ($phase === 'relocated') { rename('app', 'moved'); requireSame(file_exists('app'), false, 'original app remains'); }
    $root = realpath("$dir/vendor/$name"); $receipt = "$root/lean-bridge/package-receipt.json";
    requireSame(hash_file('sha256', $receipt), $input['inner'], 'installed receipt');
    foreach (readJson($receipt)['files'] as $path => $id) {
        requireSame(filesize("$root/$path"), $id['bytes'], $path); requireSame(hash_file('sha256', "$root/$path"), $id['sha256'], $path);
    }
    foreach (['weak', 'strict'] as $mode) {
        $out = runTool([PHP_BINARY, '-d', 'ffi.enable=1', "$mode.php"], "$base/$dir", ['PATH' => '/unavailable']);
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
