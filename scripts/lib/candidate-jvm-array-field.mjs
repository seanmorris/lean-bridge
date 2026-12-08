/** @file Bind the installed JVM record's rows field to the actual compiled and exercised array type. */
import assert from "node:assert/strict";
import { sha256 } from "../../src/capsule/node.mjs";
import { corpusCandidate } from "./candidate-npm-corpus.mjs";
import { addPayloadFieldCells,checkPayloadFieldSource,checkPayloadFieldTypes } from "./candidate-structured-payload-fields.mjs";

const name="jvm-array-field",baseName="structured-payload-fields";
export const jvmFieldHosts=["java","kotlin"];
const shape={kind: "apply",constructor: "array",arguments: [{kind: "apply",constructor: "option",arguments: [{kind: "primitive",name: "string"}]}]};
const terms={
	java: ["for (int seed = 0; seed < 24; ++seed)","T input = value.apply(seed), replacement = value.apply(seed + 1)","static Option<String>[] array(int seed) {\n        return (Option<String>[]) (seed % 5 == 0 ? new Option<?>[0] : new Option<?>[] {\n            Option.none(), Option.some(text(seed)), Option.some(\"\")","Option.none(), Option.some(text(seed)), Option.some(\"\")","check(length == Array.getLength(actual))","same(Array.get(expected, index), Array.get(actual, index), detached)","if (detached && length != 0) check(expected != actual)","invalid(malformed, StructuredValues.array(1), IllegalArgumentException.class"]
	, kotlin: ["repeat(24) { seed ->","val input = value(seed)","val replacement = value(seed + 1)","fun array(seed: Int): Array<Option<String>> = if (seed % 5 == 0) emptyArray() else arrayOf(\n        Option.none(), Option.some(text(seed)), Option.some(\"\")","Option.none(), Option.some(text(seed)), Option.some(\"\")","verify(length == ReflectArray.getLength(actual))","same(ReflectArray.get(expected, it), ReflectArray.get(actual, it), detached)","if (detached && length != 0) verify(expected !== actual)","invalid(malformed, StructuredValues.array(1), IllegalArgumentException::class.java"]
};

/**
 * Validate the field itself, not its nested Option or String as standalone fields.
 *
 * @param ir - Actual binding IR from inside the JAR.
 * @param host - The caller's language.
 * @param source - Its original compiled source.
 * @param api - Public class listing obtained from the same JAR's class file.
 */
export function checkJvmArrayField(ir,host,source,api)
{
	assert.ok(jvmFieldHosts.includes(host));checkPayloadFieldTypes(ir);checkPayloadFieldSource(host,source);
	const fields=ir.types.find(t=>t.id==="lean:Structured.Payload").fields.filter(f=>f.name==="rows");assert.equal(fields.length,1);
	assert.deepEqual(fields[0].type,shape);assert.equal(fields[0].mutability,"immutable");
	for(const term of terms[host]) assert.ok(source.includes(term),"Missing "+host+" array witness: "+term);
	const declaration=host==="java" ? "public org.leanbridge.structured.Option<java.lang.String>[] rows();" : "public final org.leanbridge.structured.kotlin.Option<java.lang.String>[] rows;";
	assert.equal(api.split(/\r?\n/u).filter(s=>s.trim()===declaration).length,1,declaration);
	return declaration;
}

/**
 * Anchor the named field to both previously verified installed executions and class files.
 *
 * @param exact - Current candidate cells.
 * @param ledger - Reviewed receipt pins.
 * @param read - Original compact evidence reader.
 */
export function addJvmArrayFieldCells(exact,ledger,read)
{
	const pin=ledger.jvmArrayField;if(!pin) return 0;
	assert.equal(addPayloadFieldCells(new Map(),ledger,read),16);
	const base=JSON.parse(read(baseName)).bases["jvm-structured-corpus"],raw=read(name),r=JSON.parse(raw);
	assert.equal(sha256(raw),pin.sha256);assert.ok(Number.isSafeInteger(pin.voComment) && pin.voComment>0);
	assert.deepEqual([r.schemaVersion,r.scope,r.candidate,ledger.candidate,r.parent,r.zip,r.upload],[1,"installed-jvm-array-field",corpusCandidate,corpusCandidate,ledger.structuredPayloadFields.sha256,base.zip,base.upload]);
	assert.deepEqual(r.field,{record: "lean:Structured.Payload",name: "rows",type: shape});assert.equal(r.routes.length,2);
	const ids=[];
	for(const [i,row] of r.routes.entries())
	{
		const b=base.routes[i];assert.deepEqual([row.path,row.archive,row.receipt,row.binding,row.model],[b.path,b.archive,b.receipt,b.binding,b.model]);
		assert.deepEqual(Object.keys(row.callers).sort(),jvmFieldHosts);
		for(const h of jvmFieldHosts)
		{
			const {api,...facts}=row.callers[h];assert.deepEqual(facts,b.callers[h]);
			const prefix="public "+(h==="kotlin" ? "final " : "")+"org.leanbridge.structured."+(h==="kotlin" ? "kotlin." : "");
			assert.equal(api,prefix+"Option<java.lang.String>[] rows"+(h==="java" ? "()" : "")+";");
			ids.push([h,"array",row.path,"field"].join("/"));
		}
	}
	for(const id of ids) assert.ok(!exact.has(id),id);
	for(const id of ids) exact.set(id,{evidence: name,voComment: pin.voComment});return ids.length;
}
