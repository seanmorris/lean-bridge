/** @file Qualify Payload.text and Payload.count from named fields visited by actual installed host callers. */
import assert from "node:assert/strict";
import { sha256 } from "../../src/capsule/node.mjs";
import { corpusCandidate } from "./candidate-npm-corpus.mjs";

export const payloadHosts={"jvm-structured-corpus": ["java","kotlin"],"nuget-corpus": ["dotnet"],"cargo-corpus": ["rust"]};
export const payloadFields=[{name: "text",shape: "string"},{name: "count",shape: "nat"}];
const routes=["ordinary-source","reviewed-ir"];
const terms={
	java: ["return new Payload(text(seed), array(seed), huge(seed), nested)","BigInteger.ONE.shiftLeft(256 + seed)","cases(StructuredValues::record, record, twiceRecord, makeRecord)","Api.callRecord(value, callback::apply)","same(input, argument, true)","same(replacement, output, true)","type.getRecordComponents()","same(field.getAccessor().invoke(expected), field.getAccessor().invoke(actual), detached)","BigInteger.valueOf(-1)"]
	, kotlin: ["return Payload(text(seed), array(seed), huge(seed), nested)","BigInteger.ONE.shiftLeft(256 + seed)","cases(StructuredValues::record, { v, f -> Api.callRecord(v) { f(it) } }","same(input, argument, true)","same(replacement, output, true)","expected.javaClass.fields.filter { !Modifier.isStatic(it.modifiers) }","same(it.get(expected), it.get(actual), detached)","BigInteger.valueOf(-1)"]
	, dotnet: ["Record(int seed) => new(Text(seed), Array(seed), Huge(seed)","BigInteger.One << (256 + seed)","Cases(\"record\", StructuredValues.Record, Api.CallRecord","Same(input, argument, true)","Same(replacement, output, true)","Same(payload.Text, result.Text)","Same(payload.Count, result.Count)","with { Count = -1 }","with { Text = null! }"]
	, rust: ["api::Payload { text: TEXT.into(), rows: array_value(seed), count: (BigUint::from(1u8) << 257usize) + seed","exercise!(call_record, twice_record, make_record, record_value, seed)","assert_eq!(actual, expected)","same(&item, &value); seen.push(item); Ok(replacement.clone())","})?, &replacement)","large.text = \"x\".repeat(3_500_000)","api::twice_record(&large, Ok).is_err()","same(&api::call_record(&value, Ok)?, &value)"]
};

/**
 * Require value generation and comparison, not merely a reference to a field
 * in declarations, docs, unrelated enum cases or unexecuted code.
 *
 * @param host - Installed profile.
 * @param source - Exact compiled caller.
 * @param values - Separate compiled value factory, used by C# only.
 */
export function checkPayloadFieldSource(host,source,values="")
{
	assert.ok(Object.hasOwn(terms,host)); assert.equal(Boolean(values),host==="dotnet");
	const combined=source+"\n"+values; for(const s of terms[host]) assert.ok(combined.includes(s),"Missing "+host+" field witness: "+s);
	assert.ok(combined.includes("λ🌿"),"No Unicode field sample"); return {source: sha256(source),...values ? {values: sha256(values)} : {}};
}

/**
 * Verify the outer record and the primitive field types, without peeking into its nested containers.
 *
 * @param ir - Binding IR from the installed component archive.
 */
export function checkPayloadFieldTypes(ir)
{
	const one=xs=>{assert.equal(xs.length,1);return xs[0];};
	const arg={kind: "named",id: "lean:Structured.Payload"};
	const r=one(ir.types.filter(t=>t.id===arg.id && t.kind==="record")),d=one(ir.declarations.filter(t=>t.id==="lean:Structured.callRecord"));
	assert.equal(d.parameters.length,2); assert.deepEqual([d.parameters[0].type,d.result.type],[arg,arg]);
	const cb=one(ir.types.filter(t=>t.id===d.parameters[1].type.id && t.kind==="callback")).callable;
	assert.deepEqual(cb.parameters.map(p=>p.type),[arg]); assert.deepEqual(cb.result.type,arg);
	for(const {name,shape} of payloadFields) assert.deepEqual(one(r.fields.filter(f=>f.name===name)).type,{kind: "primitive",name: shape});
	return {record: r.id,export: d.id,fields: payloadFields};
}

/**
 * Read only a previously qualified structured corpus from the original candidate.
 *
 * @param key - Accepted corpus evidence name.
 * @param ledger - Release ledger.
 * @param read - Receipt reader.
 */
export function payloadFieldBase(key,ledger,read)
{
	assert.ok(Object.hasOwn(payloadHosts,key)); const raw=read(key),r=JSON.parse(raw);
	const pin=key==="jvm-structured-corpus" ? ledger.jvmStructured[key] : key==="cargo-corpus" ? ledger.cargoCorpus.sha256 : ledger.nugetCorpus.sha256;
	assert.equal(sha256(raw),pin); assert.equal(r.candidate,corpusCandidate); assert.deepEqual(r.failures,[]);
	assert.deepEqual(r.results["structured-callables"].map(x=>x.path),routes);
	assert.equal(r.hosted.artifact.apiDigest,"sha256:"+r.hosted.artifact.sha256); return r;
}

/**
 * A String nested inside an array does not establish a String record field.
 * Join exactly the two declared fields on the installed hosts and both routes.
 *
 * @param exact - Already qualified cells.
 * @param ledger - Immutable release ledger.
 * @param read - Receipt reader.
 */
export function addPayloadFieldCells(exact,ledger,read)
{
	const pin=ledger.structuredPayloadFields; if(!pin) return 0;
	const key="structured-payload-fields",raw=read(key),r=JSON.parse(raw); assert.equal(sha256(raw),pin.sha256);
	assert.equal(r.schemaVersion,1); assert.equal(r.lean,"1c51c2ed7683ad33163af74d27ce8a4f1dbdda7e7c3951a49c390e560b9afbc7");
	assert.ok(Number.isSafeInteger(pin.voComment) && pin.voComment>0);
	assert.deepEqual([r.candidate,ledger.candidate,r.scope],[corpusCandidate,corpusCandidate,"installed-structured-payload-fields"]);
	assert.deepEqual(Object.keys(r.bases).sort(),Object.keys(payloadHosts).sort()); const cells=[];
	for(const [k,hosts] of Object.entries(payloadHosts))
	{
		const base=payloadFieldBase(k,ledger,read),s=r.bases[k];
		assert.deepEqual([s.receipt,s.upload,s.zip],[sha256(read(k)),base.hosted.artifact.id,base.hosted.artifact.sha256]);
		assert.deepEqual(s.routes.map(row=>row.path),routes);
		for(const [i,row] of s.routes.entries())
		{
			const b=base.results["structured-callables"][i];
			assert.deepEqual([row.model,row.binding,row.receipt],[b.model,b.bindingIr,b.receipt]);
			assert.equal(row.archive,(b.artifacts??[b.archive])[0].sha256);
			assert.deepEqual(row.contract,{record: "lean:Structured.Payload",export: "lean:Structured.callRecord",fields: payloadFields});
			assert.deepEqual(Object.keys(row.callers).sort(),hosts);
			for(const host of hosts)
			{
				const caller=row.callers[host],w=b.callers?.find(h=>h.profile===host)??b.facts;
				assert.equal(caller.source,w.source??w.caller); assert.equal(caller.checks,w.checks);
				if(host==="dotnet")
				{assert.equal(caller.values,w.values); assert.equal(caller.declaration,w.assembly);}
				assert.match(caller.declaration,/^[a-f0-9]{64}$/u);
				for(const {shape} of payloadFields) cells.push([host,shape,row.path,"field"].join("/"));
			}
		}
	}
	assert.equal(new Set(cells).size,16); for(const id of cells) assert.ok(!exact.has(id),id);
	for(const id of cells) exact.set(id,{evidence: key,voComment: pin.voComment}); return cells.length;
}
