<?php

/**
 * Exact integers where a PHP int has 32 bits. Run inside PHP-Wasm.
 *
 * The copy suite shows that numbers cross exactly. This caller shows where
 * 32-bit PHP itself changes a number before the client sees it, and that the
 * client refuses each such value where it would otherwise pass on a number
 * the caller never wrote.
 *
 * The harness runs this file twice: as written, and with the declare line
 * below removed. The two runs must print the same counts.
 */

declare(strict_types=1);

require __DIR__ . '/Vo.php';
require __DIR__ . '/Check.php';

use Vo\Check;
use Vo\Copies;
use Vo\Nat;
use Vo\Package;

$copies = new Copies(new Package($argv[1]));
Check::$recover = static function () use ($copies): void {
    Check::same($copies->call('bare', ['item' => 7]), ['item' => 7], 'a valid call works after a refusal');
    Check::same($copies->live(), 0, 'nothing is live after a refusal');
};
$copy = static fn(mixed $number): mixed => $copies->call('bare', ['item' => $number])['item'];

Check::same([PHP_INT_SIZE, PHP_INT_MAX], [4, 2147483647], 'an int has 32 bits here');
Check::that(\extension_loaded('bcmath') && !\extension_loaded('gmp'), 'this PHP has bcmath and no gmp');

// The edge of an int. One below the edge is an int. The edge itself and
// everything above it comes back as a canonical decimal string.
Check::same($copy(2147483647), 2147483647, 'the largest int stays an int');
Check::same($copy('2147483647'), 2147483647, 'the same number as text comes back as an int');
Check::same($copy('2147483648'), '2147483648', '2^31 comes back as text');
Check::same($copy('4294967295'), '4294967295', '2^32 - 1, one full limb, comes back as text');
Check::same($copy('4294967296'), '4294967296', '2^32, the first number with two limbs');

// PHP reads an integer literal past the edge as a float, without a word.
// So does arithmetic that leaves the range. The client refuses every float.
$literal = 2147483648;
Check::that(\is_float($literal), 'the literal 2147483648 is a float here');
Check::that(\is_float(PHP_INT_MAX + 1), 'PHP_INT_MAX + 1 is a float here');
Check::that(\is_float(65536 * 65536), '65536 * 65536 is a float here');
Check::that(\is_float(0x80000000), 'the literal 0x80000000 is a float here');
foreach ([$literal, PHP_INT_MAX + 1, 65536 * 65536, 0x80000000, 4294967295, 9007199254740993, -2147483649, 2.0 ** 31] as $float) {
    Check::refused('a number PHP made a float: ' . \var_export($float, true), static fn() => $copy($float), 'php');
}
// 2^53 + 1 written as a literal is already another number.
Check::that(\sprintf('%.0f', 9007199254740993) === '9007199254740992', 'the literal 9007199254740993 is 9007199254740992 as a float');
Check::same($copy('9007199254740993'), '9007199254740993', 'as text it crosses exactly');

// Turning text into a number loses it too. A cast stops at the edge, and
// arithmetic on a numeric string gives a float.
Check::same((int) '9007199254740993', PHP_INT_MAX, 'a cast to int stops at PHP_INT_MAX');
Check::that(\is_float('2147483648' + 0), 'a numeric string plus zero is a float past the edge');
Check::same(\intval('4294967296'), PHP_INT_MAX, 'intval stops at PHP_INT_MAX');
// JSON is the usual way such a number arrives. The default decoder makes a float.
$decoded = \json_decode('{"n": 9007199254740993}', true);
Check::that(\is_float($decoded['n']), 'json_decode gives a float for a large number');
Check::refused('the float json_decode gave', static fn() => $copy($decoded['n']), 'php');
$exact = \json_decode('{"n": 9007199254740993}', true, 512, JSON_BIGINT_AS_STRING);
Check::same($exact['n'], '9007199254740993', 'JSON_BIGINT_AS_STRING keeps the digits');
Check::same($copy($exact['n']), '9007199254740993', 'and that string crosses exactly');
// The edge itself: the flag turns only what does not fit into a string.
$edge = \json_decode('[2147483647, 2147483648]', true, 512, JSON_BIGINT_AS_STRING);
Check::same($edge, [2147483647, '2147483648'], 'the flag leaves 2147483647 an int and makes 2147483648 a string');
Check::same([$copy($edge[0]), $copy($edge[1])], $edge, 'both cross, each in its own form');

// Limb boundaries, checked against bcmath, which this PHP has.
$bc = static function (string $decimal): array {
    // Base-65,536 digits by repeated division, least significant first.
    $digits = [];
    while ($decimal !== '0') {
        $digits[] = (int) \bcmod($decimal, '65536');
        $decimal = \bcdiv($decimal, '65536', 0);
    }
    return $digits;
};
$powers = [];
foreach ([15, 16, 17, 31, 32, 33, 47, 48, 63, 64, 65, 96, 127, 128, 255, 256, 521, 1279, 1280] as $bits) {
    $power = \bcpow('2', (string) $bits);
    $powers[] = \bcsub($power, '1');
    $powers[] = $power;
    $powers[] = \bcadd($power, '1');
}
foreach (['999999999', '1000000000', '9999999999999999', '10000000000000000', \str_repeat('9', 100), '1' . \str_repeat('0', 100)] as $decimal) {
    $powers[] = $decimal;
}
foreach ($powers as $decimal) {
    $digits = Nat::digits($decimal, 'number');
    Check::same($digits, $bc($decimal), "the digits of $decimal are the ones bcmath computes");
    $back = Nat::value($digits);
    Check::same((string) $back, $decimal, "they give $decimal back");
    Check::same(\is_int($back), \bccomp($decimal, '2147483647') <= 0, 'and the result is an int exactly when it fits one');
    Check::same((string) $copy($decimal), $decimal, "the package copies $decimal exactly");
}

// The extension takes ints only. It converts nothing, as written and with
// this file's strict typing line removed.
Check::refused('a numeric string given to the extension', static fn() => \vo_copies_call('probe_fail_after', '5'), 'php');
Check::refused('a float given to the extension', static fn() => \vo_copies_call('probe_fail_after', 5.0), 'php');

// An int key of a PHP array has the same edge. The dictionary suite covers
// the keys. Here is the edge for an index.
Check::that(\is_float(2147483648) && !\is_int(2147483648), 'an index of 2^31 cannot be written as an int');

Check::same($copies->live(), 0, 'nothing is live at the end');
Check::report('integers', ['numbers' => \count($powers), 'live' => $copies->live()]);
