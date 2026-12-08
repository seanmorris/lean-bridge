/** @file Identify positions observed by the installed, compiled Rust public caller. */
import assert from "node:assert/strict";
import { callablePrimitives } from "../../tests/helpers/callable-fixture.mjs";
import { sha256 } from "../../src/capsule/node.mjs";
import { joinCallableCorpus } from "./candidate-callable-join.mjs";

const one=items=>{assert.equal(items.length,1); return items[0];};
/**
 * Qualify positions only for the authenticated candidate Cargo corpus.
 *
 * @param exact - Accepted cell IDs.
 * @param ledger - Immutable candidate and compact evidence pin.
 * @param read - Committed receipt reader.
 */
export function addRustCells(exact,ledger,read)
{
	const bytes=read("cargo-corpus"), {voComment,sha256: digest}=ledger.cargoCorpus;
	assert.equal(sha256(bytes),digest); const r=JSON.parse(bytes);
	assert.equal(r.candidate,ledger.candidate); assert.equal(r.scope,"direct-cargo-corpus"); assert.deepEqual(r.failures,[]);
	assert.equal(r.hosted.runId,48013241283); assert.equal(r.hosted.artifact.sha256,"ffd83547dd65fd20e89c5c58775189ca4b904ef66c891da00af7ee0a9f31558d");
	assert.deepEqual(r.compiler,{
		cargo: "cargo 1.90.0 (840b83a10 2025-07-30)"
		, cargoSha256: "51de284e8bb0d03dcee595a0fb1cb3a952fe9e7e4b953a8b1467b7f71725b561"
		, rustcSha256: "e6abf55ab1859e7c990be77fd593f51661ea99fb2fde626ae9f4108aaa34e7fa"
	});
	joinCallableCorpus(exact,r,{
		profile: "rust",prefix: "cargo",voComment,unitCompared: true
		, validate: (row,fixture)=>{
			const name={callables: "callables-api",compounds: "compounds-api","structured-callables": "structured-api"}[fixture];
			assert.equal(row.archive.path,"archives/"+name+"-1.0.0.crate");
			for(const hash of [row.archive.sha256,row.vendor,row.lock,row.inner]) assert.match(hash,/^[a-f0-9]{64}$/u);
			assert.ok(row.facts.checks>=100); assert.equal(row.facts.sourceFreeChecks,row.facts.checks);
			assert.equal(row.facts.rejected.length,fixture==="callables" ? 8 : 11);}
	});
}

/**
 * Match the caller's exercised methods and fields to declarations inside its installed crate.
 * Rust inspects the callback's Unit value. Transparent alias callbacks carry the target record.
 *
 * @param fixture - Candidate Rust suite.
 * @param ir - Binding IR checked against the archive and the handoff.
 * @param caller - Pinned source whose digest matches the installed execution.
 */
export function rustPositionFacts(fixture,ir,caller)
{
	const uses=s=>assert.ok(caller.includes(s),"Missing compiled Rust caller expression: "+s);
	const decl=n=>one(ir.declarations.filter(d=>d.name===n)), def=id=>one(ir.types.filter(t=>t.id===id));
	const direct=["parameter","result"], all=[...direct,"callback-parameter","callback-result"];
	if(fixture==="compounds")
	{
		const owner={kind: "named",id: "lean:Compounds.Packet"}, d=decl("transform"), record=def(owner.id);
		assert.equal(record.kind,"record"); assert.deepEqual(d.parameters.map(p=>p.type),[owner]); assert.deepEqual(d.result.type,owner);
		uses("let mut copied = api::transform(&packet)?;");
		uses("exercise!(option_uint32, result_uint32, tuple_uint32, u32,");
		for(const op of ["option","result","tuple"]) uses("same(&"+op+"(&");
		return Object.entries({option: "choice",tuple: "products",result: "nested",array: "rows"}).map(([shape,field])=>{
			const f=one(record.fields.filter(v=>v.name===field)); assert.equal(f.type.kind,"apply"); assert.equal(f.type.constructor,shape);
			uses("same(&copied."+field+",");
			if(shape==="array") return {shape,field,record: owner.id,positions: ["field"]};
			const method=decl(shape+"_uint32"); assert.equal(method.parameters.length,1);
			assert.deepEqual(method.result.type,method.parameters[0].type); assert.equal(method.result.type.constructor,shape);
			return {shape,field,record: owner.id,export: method.id,positions: [...direct,"field"]};
		});
	}
	const primitive=fixture==="callables"; if(!primitive) assert.equal(fixture,"structured-callables");
	uses("same(&api::$call("); uses("same(&item, &value); seen.push(item); Ok(replacement.clone())");
	uses("})?, &replacement);"); uses("check(seen.len() == 2);"); uses("api::$make(");
	const pairs=primitive ? callablePrimitives : ["array","list","option","result","tuple","record","variant","alias"].map(s=>[s[0].toUpperCase()+s.slice(1),s]);
	return pairs.map(([name,shape])=>{
		const d=decl("call"+name); assert.equal(d.parameters.length,2);
		const [v,c]=d.parameters; assert.deepEqual(v.type,d.result.type); assert.equal(c.ownership,"borrow");
		const cb=def(c.type.id); assert.equal(cb.kind,"callback"); let expected=v.type;
		if(primitive) assert.deepEqual(v.type,{kind: "primitive",name: shape});
		else if(["alias","record","variant"].includes(shape))
		{
			assert.equal(v.type.kind,"named"); const named=def(v.type.id); assert.equal(named.kind,shape);
			if(shape==="alias")
			{ expected=named.target; assert.equal(def(expected.id).kind,"record"); }
		}
		else
		{ assert.equal(v.type.kind,"apply"); assert.equal(v.type.constructor,shape); }
		assert.deepEqual(cb.callable.parameters.map(p=>p.type),[expected]); assert.deepEqual(cb.callable.result.type,expected);
		const suffix=shape==="float64" ? "float" : shape;
		uses("exercise!(call_"+suffix+", twice_"+suffix+", make_"+suffix+",");
		return {shape,export: d.id,callback: cb.id,positions: shape==="alias" ? direct : all};
	});
}
