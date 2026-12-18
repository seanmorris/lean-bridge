/** @file Discriminate Packet.word's Subtype check from the enclosing record constraint and the adjacent Fin. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {sha256} from "../../src/capsule/node.mjs";
import {nestedFinField} from "./candidate-nested-fin-field.mjs";

const mod="NestedCheckedRecords";
export const nestedWordSite={record: mod+".Packet",field: "word",site: mod+".first",constructor: mod+".mkWord",enclosing: mod+".mkPacket"};
/**
 * Locate the nested machine word field in the binding IR.
 *
 * @param ir - Public binding IR for this author route.
 */
export function nestedWordField(ir)
{
	nestedFinField(ir);
	const first=ir.declarations.find(d=>d.id==="lean:"+nestedWordSite.site);
	const refs=first.source.extensions["lean-lang.org/refinements"];
	assert.deepEqual(refs.parameters,[{
		kind: "checked-record"
		, name: nestedWordSite.record
		, constructor: nestedWordSite.enclosing
		, fields: [{name: "digit",refinement: {kind: "fin",bound: "10"}},{name: "word",refinement: {kind: "subtype",constructor: nestedWordSite.constructor}}]}]);
	assert.equal(refs.result,null);return {...nestedWordSite};
}
/**
 * Construct the expected nested word result for an author route.
 *
 * @param route - Ordinary Lean source or reviewed binding route.
 */
export const nestedWordOutput=route=>{
	assert.ok(["ordinary","reviewed"].includes(route));const arg=route==="ordinary"?"arg0":"value0",wide=((1n<<130n)+7n).toString();
	return [wide,arg+".word was rejected by NestedCheckedRecords.mkWord",arg+" was rejected by NestedCheckedRecords.mkPacket",wide,""].join("\n");
};
/**
 * Select the original JVM caller for the nested field.
 *
 * @param profile - Selected host and toolchain profile.
 * @param route - Ordinary Lean source or reviewed binding route.
 */
export async function nestedWordCaller(profile,route)
{
	assert.ok(["java","kotlin"].includes(profile));assert.ok(["ordinary","reviewed"].includes(route));
	const raw=await readFile(new URL("../../tests/fixtures/candidate-jvm-subtype-field/Consumer."+(profile==="java"?"java":"kt"),import.meta.url));
	assert.equal(sha256(raw),profile==="java"?"50fc6290bdaca735e799c350c4d17dab26b4acae5ce7f123f7551a7e14c0dbd6":"3c6e2e2879cdabdbb5b9263ac55270e68b1208cd3322d988089a83695a5c6522");
	return Buffer.from(raw.toString().replaceAll("ROUTE_PREFIX",route==="ordinary"?"arg":"value"));
}
