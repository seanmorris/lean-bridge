/**
 * Derive the PHP-Wasm suites from the PHP FFI suites in ../php/ffi. The
 * callers are the same files. Each difference is one entry in the table
 * below, and an entry that no longer matches its file stops the run.
 *
 * Every entry exists because a PHP int has 32 bits here, or because a View
 * token is an address, or because Zend guards the visit in native code.
 *
 * @file
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const source = join(import.meta.dirname, "../php/ffi");
const numbers64 = `$numbers = [
    [0, 0], [1, 1], [2147483647, 2147483647], [2147483648, 2147483648], [4294967295, 4294967295],
    [4294967296, 4294967296], [9007199254740993, 9007199254740993], [PHP_INT_MAX, PHP_INT_MAX],
    ['9223372036854775808', '9223372036854775808'], ['18446744073709551615', '18446744073709551615'],
    ['18446744073709551616', '18446744073709551616'], [$power(128), '340282366920938463463374607431768211456'],
    [$mersenne521, $mersenne521],
    // A small number written as a string comes back as an int.
    ['5', 5], ['9223372036854775807', PHP_INT_MAX], ['0', 0],
];`;
// Past 2,147,483,647 an integer literal is a float in this PHP, so the
// same numbers are written as decimal strings, and they come back as such.
const numbers32 = `$numbers = [
    [0, 0], [1, 1], [2147483647, 2147483647], ['2147483648', '2147483648'], ['4294967295', '4294967295'],
    ['4294967296', '4294967296'], ['9007199254740993', '9007199254740993'], [PHP_INT_MAX, PHP_INT_MAX],
    ['9223372036854775808', '9223372036854775808'], ['18446744073709551615', '18446744073709551615'],
    ['18446744073709551616', '18446744073709551616'], [$power(128), '340282366920938463463374607431768211456'],
    [$mersenne521, $mersenne521],
    // A small number written as a string comes back as an int.
    ['5', 5], ['2147483647', PHP_INT_MAX], ['0', 0],
];`;
// PHP_INT_MAX is not SIZE_MAX here. -1 is, once C reads it as a size_t.
const unlimited = ["$copies->failAfter(PHP_INT_MAX);", "$copies->failAfter(-1);"];
const stop = [
	`\\fwrite(STDERR, 'check ' . (self::$checks + 1) . " failed: $label\\n");`
	, `echo "\\ncheck ", self::$checks + 1, " failed: $label\\n";`
];

/** Each row: text in the FFI file, its replacement, and how often it occurs. */
export const differences = {
	"Check.php": [
		// The embedded PHP has no STDERR. A failure is one line of output.
		[...stop, 1]
		, ["'host' => 'php-ffi'", "'host' => 'php-wasm'", 1]
	]
	, "copies.php": [
		[
			"Check::same(PHP_INT_MAX, 9223372036854775807, 'this PHP has 64-bit ints');"
			, "Check::same(PHP_INT_MAX, 2147483647, 'this PHP has 32-bit ints');"
			, 1
		]
		, [numbers64, numbers32, 1]
		, ["['item' => ['item' => 9007199254740993]]", "['item' => ['item' => '9007199254740993']]", 1]
		, [...unlimited, 2]
		// PHP-Wasm on Node cannot free an array nested about 6,800 levels deep:
		// the JavaScript stack overflows. 1,000 steps is still past the client's
		// own limit of 1,000 levels, and PHP can free it.
		, ['"$operation at 5,000 steps"', '"$operation at 1,000 steps"', 1]
		, ["$build(5000)", "$build(1000)", 1]
		// The package charges carrier bytes against 16 MiB. The wasm32 carriers
		// are smaller, so the largest text it copies is 32 bytes longer.
		, ["8388536", "8388568", 2]
		, ["8,388,536", "8,388,568", 1]
		, ["8388537", "8388569", 1]
	]
	, "dictionaries.php": [
		// The keys at the edge of an int, where PHP turns a numeric key into one.
		["9223372036854775807", "2147483647", 1]
		, ["9223372036854775808", "2147483648", 2]
		, [...unlimited, 1]
	]
	, "views.php": [
		// The token is 32 bytes at an address. The client flips the bit there.
		["$forged->token->{$field} ^= 1 << $bit;", "$forged->flip($field, $bit);", 1]
		// Zend refuses these two nested destruction attempts in native code.
		, ["Check::$layers['php'] += 2;", "Check::$layers['native'] += 2;", 1]
	]
};
const strictLine = "declare(strict_types=1);\n";

/**
 * Remove a caller's strict typing line.
 *
 * @param text - PHP source with exactly one such line.
 */
export function weaken(text)
{
	assert.equal(text.split(strictLine).length - 1, 1, "strict typing line");
	return text.replace(strictLine, "");
}

/**
 * The text of one derived file.
 *
 * @param name - File name in ../php/ffi.
 * @param strict - False removes the caller's strict typing line.
 */
export function derive(name, strict = true)
{
	let text = readFileSync(join(source, name), "utf8");
	for(const [from, to, count] of differences[name])
	{
		assert.equal(text.split(from).length - 1, count, `${name}: ${from.slice(0, 60)}`);
		text = text.replaceAll(from, to);
	}
	return strict ? text : weaken(text);
}
