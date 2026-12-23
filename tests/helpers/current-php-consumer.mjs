/**
 * Live reflection expectations, independent of the PHP generators. The original
 * positional callers remain the inputs to historical receipt replay.
 *
 * @file
 */
import assert from "node:assert/strict";

const modules = new Map([
	["LeanCompounds", "compounds"]
	, ["LeanLists", "lists"]
	, ["LeanCollections", "collections"]
	, ["LeanHostNullDemo", "host-null"]
	, ["LeanAliases", "aliases"]
	, ["LeanVariants", "variants"]
	, ["LeanCallables", "callables"]
	, ["LeanStructured", "structured"]
	, ["lean-bridge-callables/wasm", "callables"]
	, ["lean-bridge-structured/wasm", "structured"]
]);

// Match the binders in the fixture libraries, including the functions that
// Collections re-exports from Arrays and Records. PHP reserves Bytes.
const names = {
	compounds: "'value'"
	, lists: "str_starts_with($fn, 'reverse_') || in_array($fn, ['join', 'mix'], true) ? 'xs' : ($fn === 'generate' ? 'n' : 'value')"
	, aliases: "$fn === 'produce' ? 'count' : 'value'"
	, variants: "$fn === 'produce' ? 'size' : 'value'"
	, callables: "str_starts_with($fn, 'make_') ? 'captured' : 'value callback'"
	, structured: "$fn === 'retain_record' ? 'callback' : (str_starts_with($fn, 'make_') ? 'captured' : 'value callback')"
	, "host-null": "match ($fn) { 'call_host' => 'value callback', 'make_closure' => 'captured', default => 'value' }"
	, collections: `match ($fn) {
        'array_add' => 'offset xs',
        'array_check_elements' => 'u b u8 u16 u32 u64 i8 i16 i32 i64 n z f32 f64 s bytes_ c us isz',
        'record_inspect' => 'p', 'record_shuffle' => 'packet', 'record_reverse' => 'values',
        'record_empty' => '_value', 'record_single', 'record_count', 'record_duplicate' => 'value',
        'generate' => 'n', default => 'xs'
    }`
};

// Only top-level exact integers get a class hint. Scalar hints would coerce
// values in weak callers. The reviewed contract supplies its own slot names.
const exact = {
	lists: "$fn === 'generate'"
	, collections: "$fn === 'generate' || ($fn === 'array_add' && $index === 0)"
	, aliases: "in_array($fn, ['echo_nat', 'echo_int', 'echo_uint64', 'echo_usize', 'produce'], true)"
		+ " || (PHP_INT_SIZE === 4 && in_array($fn, ['echo_uint32', 'echo_int64', 'increment'], true))"
	, variants: "$fn === 'produce' || (PHP_INT_SIZE === 4 && $fn === 'make')"
	, callables: "$index === 0 && in_array(substr($fn, strpos($fn, '_') + 1), "
		+ "PHP_INT_SIZE === 4 ? ['uint32', 'uint64', 'int64', 'nat', 'int', 'usize'] : ['uint64', 'nat', 'int', 'usize'], true)"
};

/**
 * Adapt only the reflection predicate in the live caller. Unrelated fixtures
 * and the archived programs keep their own checks.
 *
 * @param source - PHP caller in the requested lexical mode.
 * @param library - PHP namespace (native) or fixture ID (Wasm).
 */
export function currentPhpConsumer(source, library)
{
	// php-recursive.php shares the namespace, but checks types and passing
	// mode instead of positional names. Require its own check exactly once.
	if(library === "LeanStructured" && source.includes("LeanStructured\\call_recursive("))
	{
		const predicate = "check((string)$parameter->getType()==='mixed'&&!$parameter->isPassedByReference());";
		assert.equal(source.split(predicate).length, 2, "php-recursive");
		assert.ok(!source.includes("PARAMETER_PREFIX"));
		return source;
	}
	const family = modules.get(library) ?? library;
	if(!Object.hasOwn(names, family)) return source;
	const host = family === "host-null";
	const previous = host ? "$parameter->getName() === PARAMETER_PREFIX . $index"
		: "(string) $parameter->getType() === 'mixed' && $parameter->getName() === PARAMETER_PREFIX . $i";
	assert.equal(source.split(previous).length, 2, family);
	assert.equal(source.split("function check(").length, 2, family);
	return source.replace(previous, "matchesParameter($parameter)")
		.replace("function check(", `function matchesParameter(ReflectionParameter $parameter): bool {
    $fn = $parameter->getDeclaringFunction()->getShortName();
    $index = $parameter->getPosition();
    $names = ${names[family]};
    $name = PARAMETER_PREFIX === 'value' ? 'value' . $index : explode(' ', $names)[$index];
    $type = (${exact[family] ?? "false"}) ? \\Brick\\Math\\BigInteger::class : 'mixed';
    if ($parameter->getName() !== $name || (string) $parameter->getType() !== $type) {
        throw new RuntimeException("$fn parameter $index: expected $type $name, got "
            . $parameter->getType() . ' ' . $parameter->getName());
    }
    return true;
}
function check(`);
}
