/** @file Exact wasm32 public calls that inspect alias and variant packet members after a Lean round trip. */
import assert from "node:assert/strict";
import {sha256} from "../../src/capsule/node.mjs";
import {phpWasmDriverHashes} from "../../tests/helpers/type-corpus-php-wasm-evidence.mjs";
import {containerMemberContract} from "./candidate-native-container-fields.mjs";
import {variantPacketFields} from "./candidate-variant-packet-fields.mjs";

export const zendPacketSuites={
	"php-wasm-aliases": ["php-wasm","aliases","ALIAS","installed PHP-Wasm aliases preserve named contracts and wasm32 values on both source paths"]
	, "php-wasm-variants": ["php-wasm","variants","VARIANT","installed PHP-Wasm variants preserve named constructors in Node, Composer and Chromium"]
};
/**
 * Verify the Packet members exposed to the PHP-Wasm application.
 *
 * @param suite - Selected application or signature suite.
 * @param ir - Public binding IR for this author route.
 * @param source - Original source or archive input.
 */
export function zendPacketMembers(suite,ir,source)
{
	assert.ok(Object.hasOwn(zendPacketSuites,suite));const alias=suite==="php-wasm-aliases";
	const terms=alias?["$out = LeanAliases\\change_packet($packet);","same($out, new Packet($big($i + 1), $packet->text, $packet->rows, $packet->maybe, $packet->outcome));","$out !== $packet"]
		:["new Packet($signals[2], $events","$out = call('echo_nested', $input); same($out, $input);","$out->value->current !== $packet->current","$events[0] = new SignalStopped(); same($out->value->events, $signals);","new Packet(new SignalIdle(), [], null, [])"];
	for(const t of terms)assert.ok(source.includes(t),t);
	return alias?[containerMemberContract(ir,"aliases")]:variantPacketFields(ir);
}
/**
 * Check the installed Packet results for this suite.
 *
 * @param suite - Selected application or signature suite.
 * @param o - Captured PHP-Wasm Packet output.
 */
export function checkZendPacketObservation(suite,o)
{
	assert.ok(Object.hasOwn(zendPacketSuites,suite));const alias=suite==="php-wasm-aliases";
	assert.equal(o.php,"8.4.1");
	const names=["unit","bool","uint8","uint16","uint32","uint64","int8","int16","int32","int64","nat","int","float32","float64","string","bytes","char","usize","isize"];
	if(alias)
	{assert.deepEqual(o.primitives.map(p=>p.name).sort(),[...names].sort());assert.ok(o.primitives.every(p=>Number.isSafeInteger(p.checks)&&p.checks>0));}
	else assert.deepEqual(o.primitives,names);
	if(alias)
	{assert.equal(o.aliases,27);assert.ok(o.checks>5000);}
	else
	{assert.deepEqual([o.families,o.constructors],[7,18]);assert.ok(o.checks>20000&&o.calls>4000&&o.rejected>50);}
}
/**
 * Derive the Packet observations from the retained release.
 *
 * @param suite - Selected application or signature suite.
 * @param ir - Public binding IR for this author route.
 * @param row - Recorded observations for one author route.
 */
export async function zendPacketFacts(suite,ir,row)
{
	const alias=suite==="php-wasm-aliases",f=alias?await import("../../tests/helpers/php-wasm-alias-fixture.mjs"):await import("../../tests/helpers/php-wasm-variant-fixture.mjs");
	const [caller,request]=alias?[f.phpWasmAliasConsumer,f.phpWasmAliasRequest]:[f.phpWasmVariantConsumer,f.phpWasmVariantRequest];
	const e=row.phpWasm;assert.deepEqual(row.observation,e.executions[0].observation);
	const members=["weak","strict"].map(mode=>{
		const source=caller(mode,row.path),id=sha256(source);
		assert.deepEqual([e.consumerSources[mode],e.deployment[mode+".php"].sha256],[id,id]);
		return zendPacketMembers(suite,ir,source);
	});
	assert.deepEqual(members[0],members[1]);assert.notEqual(e.consumerSources.weak,e.consumerSources.strict);
	for(const k of ["embedded","composer"])assert.deepEqual([e.requests[k],e.deployment["request-"+k+".json"].sha256],[sha256(request(k)),sha256(request(k))]);
	for(const [path,h] of Object.entries(phpWasmDriverHashes))assert.equal(e.deployment[path].sha256,h);
	assert.equal(e.driverSha256,phpWasmDriverHashes["driver.mjs"]);for(const v of [e.nodeSha256,e.browserSha256])assert.match(v,/^[a-f0-9]{64}$/u);
	return {members: members[0],sources: e.consumerSources,requests: e.requests,drivers: phpWasmDriverHashes,node: e.nodeSha256,browser: e.browserSha256};
}
