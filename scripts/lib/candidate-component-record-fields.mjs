/** @file Identify the direct record fields actually compared by the installed Composer and Wasmtime clients. */
import assert from "node:assert/strict";
import { copiedRecordShapes } from "./candidate-native-collection.mjs";

export const componentRecordSuites={
	"php-collections": ["php","collections","COLLECTION","installed native PHP collections preserve original records and nested arrays on both source paths"]
	, "wit-collections": ["wit","collections","COLLECTION","installed WIT collections preserve copied values on both source paths"]
};
/**
 * Require the positive, changed-field and nested-record checks in the client tied to the archive.
 *
 * @param suite - Exact installed test.
 * @param ir - Binding IR from that package.
 * @param source - The public program hashed by the installed test.
 */
export function componentRecordFields(suite,ir,source)
{
	assert.ok(Object.hasOwn(componentRecordSuites,suite) || suite==="php-wasm-collections");const terms=suite!=="wit-collections" ? [
		"$scalar = new Primitives(...$arguments);"
		, "check(callPublic('record_inspect', $scalar))"
		, "for ($i = 1; $i < 19; ++$i)"
		, "$values[$i] = $changed[$i]; check(!callPublic('record_inspect', new Primitives(...$values)))"
		, "new Packet('packet', [[$scalar, $scalar], [], [$scalar]]"
		, "new Packet('packet!', [[$scalar], [], [$scalar, $scalar]]"
		, "same(callPublic('record_shuffle', $input), $expected);"
	] : [
		"value known = primitives(), inspected = run(\"record-inspect\", &known);"
		, "CHECK(inspected.kind == WASMTIME_COMPONENT_BOOL && inspected.of.boolean)"
		, "for (size_t i = 1; i < 19; ++i)"
		, "altered.of.record.data[i].val ="
		, "run(\"record-inspect\", &altered); CHECK(inspected.kind == WASMTIME_COMPONENT_BOOL && !inspected.of.boolean)"
		, "SEQ(SEQ(primitives()), empty(), SEQ(primitives(), primitives()))"
		, "expect(\"record-shuffle\", packet(false), packet(true));"
	];
	for(const term of terms) assert.ok(source.includes(term),suite+": "+term);return copiedRecordShapes(ir);
}
