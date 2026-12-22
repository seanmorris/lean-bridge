/**
 * Independent PHP caller inputs, declarations and error expectations.
 *
 * @file
 */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { corpusCases, corpusHostCase, corpusSignatures } from "../fixtures/type-corpus/cases.mjs";

const fixture = await readFile(new URL("../fixtures/type-corpus/consumers/php.php", import.meta.url), "utf8");

// Independent expectations from Shop/Pricing.lean and Telemetry/Readings.lean,
// not inferred from the package we are testing. PHP reserves the Bytes helper.
const namedArguments = `function expectedParameter(string $operation, int $index): string {
    if (PARAMETER_PREFIX === 'value') return 'value' . $index;
    $names = match ($operation) {
        'quoteUnits' => 'units', 'basketTotal' => 'price quantity', 'refund' => 'balance amount',
        'receiptLabel' => 'heading suffix', 'restock' => 'values amount', 'regroup' => 'values',
        'revise' => 'basket', 'nextSerial' => 'serial', 'previousBalance' => 'balance',
        'enabled' => 'flag', 'keepMarker' => 'marker', 'reverseBlob' => 'bytes_',
        'nextTag' => 'tag', 'nextBatch' => 'batch', 'reduceGrade' => 'grade',
        'reduceStock' => 'stock', 'reduceOffset' => 'offset', 'reverseRate' => 'rate',
        'reversePrice' => 'price', 'measureTick' => 'tick', 'accumulate' => 'total samples',
        'calibrate' => 'reading offset', 'channelLabel' => 'channel suffix',
        'offsetSamples' => 'values offset', 'rotateRows' => 'values', 'advanceFrame' => 'frame',
        'wrapClock' => 'clock', 'nextOffset' => 'offset', 'invertStatus' => 'flag',
        'acknowledge' => 'marker', 'mirrorPayload' => 'bytes_', 'advanceTag' => 'tag',
        'advanceSequence' => 'sequence', 'raiseGrade' => 'grade', 'raiseLevel' => 'level',
        'raiseBaseline' => 'baseline', 'halveSample' => 'sample', 'halveMeasure' => 'measure'
    };
    return explode(' ', $names)[$index];
}
`;

/**
 * Put every public call in the selected PHP lexical caller mode.
 *
 * @param mode - Weak or strict caller typing.
 * @param profile - Native or wasm32 PHP transport.
 * @param sourcePath - Source contract whose exact argument names must survive.
 * @param signature - Current public binders or the unmodified archived client.
 */
export const corpusPhpSource = (mode, profile = "php-native", sourcePath = "ordinary-source", signature = "positional") => {
	assert.ok(["weak", "strict"].includes(mode));
	assert.ok(["php-native", "php-wasm"].includes(profile));
	assert.ok(["ordinary-source", "reviewed-ir"].includes(sourcePath));
	assert.ok(["positional", "named"].includes(signature));
	let source = fixture.replace('const PROFILE = "php-native";', 'const PROFILE = "' + profile + '";');
	if(signature === "named")
	{
		assert.equal(source.split("PARAMETER_PREFIX . $i").length, 3);
		assert.equal(source.split("$parameter->getType() === 'mixed'").length, 3);
		const observation = "$observed = encode($result, $signature['result'], $module);";
		assert.equal(source.split(observation).length, 2);
		source = source.replace("function declarations(", namedArguments + "function declarations(")
			.replace(observation, observation + `
    if (count($args) > 1) {
        $named = [];
        foreach (array_reverse($args, true) as $i => $argument)
            $named[expectedParameter($entry['operation'], $i)] = $argument;
        check(encode($call(...$named), $signature['result'], $module) === $observed, 'Named call mismatch');
    }`)
			.replaceAll("PARAMETER_PREFIX . $i", "expectedParameter($operation, $i)")
			.replace("$parameter->getType() === 'mixed'"
				, "$parameter->getType() === (in_array($signature['parameters'][$i], exactTypes(), true) ? \\Brick\\Math\\BigInteger::class : 'mixed')");
	}
	return source.replace("declare(strict_types=0);", `declare(strict_types=${mode === "strict" ? 1 : 0});`).replace('const MODE = "weak";', `const MODE = "${mode}";`)
		.replace('const PARAMETER_PREFIX = "arg";', `const PARAMETER_PREFIX = "${sourcePath === "reviewed-ir" ? "value" : "arg"}";`);
};

export const phpRuntimeCases = Object.freeze({
	"null-string": "TypeError", "null-bytes": "TypeError"
	, "null-array": "TypeError", "null-record": "TypeError"
	, "null-nat": "TypeError", "null-bool": "TypeError"
	, "numeric-string": "TypeError", "float-as-int": "TypeError"
	, "wrong-nat-wrapper": "TypeError", "wrong-u64-wrapper": "TypeError"
	, "raw-bytes": "TypeError", "negative-u64": "ValueError"
	, "non-list": "TypeError", "nested-non-list": "TypeError"
	, "malformed-utf8": "ValueError", "record-utf8": "ValueError"
	, "forged-record": "TypeError", "forged-nat": "ValueError"
	, "bytes-limit": "ValueError", "string-limit": "ValueError"
	, "array-limit": "ValueError", "output-limit": "LeanBridgeError"
});

export const phpWasmRuntimeCases = Object.freeze({ ...phpRuntimeCases
	, "wrong-u32-wrapper": "TypeError", "wrong-i64-wrapper": "TypeError" });

/**
 * Independent coordinates for the two matching PHP-Wasm package ecosystems.
 *
 * @param library - Renamed corpus library.
 */
export const corpusPhpWasmSettings = library => ({
	npm: { name: library.id + "-php-wasm-corpus", version: "1.0.0" }
	, composer: { name: "lean-bridge-corpus/" + library.id + "-php-wasm", version: "1.0.0" }
});

/**
 * Give callers independent declarations and inputs, never oracle answers.
 *
 * @param library - Renamed shared corpus library.
 * @param profile - Native or wasm32 PHP transport.
 * @param arrangement - Composer installation or descriptor-mounted PHP sources.
 */
export const corpusPhpRequest = (library, profile = "php-native", arrangement = "composer") => ({
	module: library.phpModule, profile
	, autoload: arrangement === "composer" ? "vendor/autoload.php" : "vendor/" + corpusPhpWasmSettings(library).composer.name + "/bootstrap.php"
	, operations: Object.fromEntries(library.operations.map((name, i) => [name, library.snakeOperations[i]]))
	, signatures: corpusSignatures(library)
	, cases: corpusCases(library).map(entry => corpusHostCase(entry, profile))
	, runtimeCases: profile === "php-native" ? phpRuntimeCases : phpWasmRuntimeCases
});

/**
 * Preserve declaration field order for reflection and named constructor calls.
 *
 * @param library - Renamed corpus library.
 * @param profile - Native or wasm32 PHP transport.
 * @param arrangement - Composer or descriptor-mounted API.
 */
export const corpusPhpRequestJson = (library, profile = "php-native", arrangement = "composer") => JSON.stringify(corpusPhpRequest(library, profile, arrangement), null, 2) + "\n";
