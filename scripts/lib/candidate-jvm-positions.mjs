/** @file Review exactly which compiled Java and Kotlin calls observe an argument, return, field or callback. */
import assert from "node:assert/strict";
import { sha256 } from "../../src/capsule/node.mjs";

const names = ["Unit","Bool","UInt8","UInt16","UInt32","UInt64","Int8","Int16","Int32","Int64","Nat","Int","Float32","Float","String","Bytes","Char","USize","ISize"];
const fields = {option: "choice",result: "nested",tuple: "products"};
const structured = ["array","list","option","result","tuple","record","variant","alias"];
const structuredPositions = s=>s==="alias" ? ["parameter","result"] : ["parameter","result","callback-parameter","callback-result"];
const kind = n=>n==="Float" ? "float64" : n.toLowerCase();
const positions = n=>["parameter","result",...n==="Unit" ? [] : ["callback-parameter"],"callback-result"];
const one = rows=>{assert.equal(rows.length,1); return rows[0];};

/**
 * Inspect the compiled model and exact caller source whose digest is bound to the
 * offline installed run. For Unit the host caller does not inspect its callback input.
 *
 * @param fixture - Independently completed Maven suite.
 * @param ir - Binding IR in the verified compiler model.
 * @param source - Exact downstream caller compiled in the original run.
 * @param profile - Java or Kotlin.
 */
export function jvmPositionFacts(fixture,ir,source,profile)
{
	assert.ok(["java","kotlin"].includes(profile));
	const method = name=>one(ir.declarations.filter(d=>d.name===name));
	const definition = id=>one(ir.types.filter(t=>t.id===id));
	const uses = marker=>assert.ok(source.includes(marker),"Missing original "+profile+" call: "+marker);
	if(fixture==="structured-callables")
	{
		uses("same(input, argument, true)"); uses("same(replacement, output, true)");
		uses(profile==="java" ? "check(invoked[0] == 2)" : "verify(invoked == 2)");
		return structured.map(shape=>{
			const host = shape[0].toUpperCase()+shape.slice(1), d = method("call"+host);
			assert.equal(d.parameters.length,2); const [value,callback] = d.parameters;
			assert.deepEqual(value.type,d.result.type); assert.equal(callback.ownership,"borrow");
			let expected = value.type;
			if(["record","variant","alias"].includes(shape))
			{
				assert.equal(value.type.kind,"named"); const named = definition(value.type.id);
				assert.equal(named.kind,shape);
				if(shape==="alias")
				{
					expected=named.target; assert.equal(definition(expected.id).kind,"record");
				}
			}
			else
			{ assert.equal(value.type.kind,"apply"); assert.equal(value.type.constructor,shape); }
			const cb=definition(callback.type.id); assert.equal(cb.kind,"callback");
			assert.deepEqual(cb.callable.parameters.map(p=>p.type),[expected]); assert.deepEqual(cb.callable.result.type,expected);
			const factory=shape==="alias" ? "record" : shape;
			uses("cases(StructuredValues::"+factory+",");
			uses(profile==="java" ? "Api.call"+host+"(value, callback::apply)" : "Api.call"+host+"(v) { f(it) }");
			uses("Api.twice"+host+"("); uses("Api.make"+host+"(");
			return {shape,export: d.id,callback: cb.id,positions: structuredPositions(shape)};
		});
	}
	if(fixture==="callables") return names.map(n=>{
		const shape = kind(n), d = method("call"+n), target = {kind: "primitive",name: shape};
		assert.equal(d.parameters.length,2); assert.deepEqual(d.parameters[0].type,target); assert.deepEqual(d.result.type,target);
		assert.equal(d.parameters[1].ownership,"borrow"); const cb = definition(d.parameters[1].type.id);
		assert.equal(cb.kind,"callback"); assert.deepEqual(cb.callable.parameters.map(p=>p.type),[target]); assert.deepEqual(cb.callable.result.type,target);
		const host = n.replace("UInt","Uint").replace("USize","Usize").replace("ISize","Isize");
		if(n==="Unit") uses(profile==="java" ? "Api.callUnit(value, v -> { });" : "Api.callUnit(value) { };");
		else uses(profile==="java" ? "equal(Api.call"+host+"(value, v -> v), value)" : "equal(Api.call"+host+"(value) { it }, value)");
		uses("Api.twice"+host+"("); uses("Api.make"+host+"(");
		return {shape,export: d.id,positions: positions(n)};
	});
	assert.equal(fixture,"compounds"); const transform = method("transform"), owner = {kind: "named",id: "lean:Compounds.Packet"};
	assert.deepEqual(transform.parameters.map(p=>p.type),[owner]); assert.deepEqual(transform.result.type,owner);
	const rec = definition(owner.id); assert.equal(rec.kind,"record");
	uses("exercise(Api::optionUint32, Api::resultUint32, Api::tupleUint32"); uses("Api.transform(packet)");
	return Object.entries(fields).map(([shape,field])=>{
		const d = method(shape+"_uint32"); assert.equal(d.parameters.length,1); assert.equal(d.parameters[0].type.kind,"apply");
		assert.equal(d.parameters[0].type.constructor,shape); assert.deepEqual(d.parameters[0].type,d.result.type);
		const f = one(rec.fields.filter(f=>f.name===field)); assert.equal(f.type.kind,"apply"); assert.equal(f.type.constructor,shape);
		uses("equal(copied."+field+"(),");
		return {shape,export: d.id,record: owner.id,field,positions: ["parameter","result","field"]};
	});
}

/**
 * Join only the pinned passing fixtures. Authenticating the overall failed job never
 * qualifies its failed structured suite, and the skipped Unit observation stays open.
 *
 * @param exact - Accepted complete inventory cell IDs.
 * @param ledger - Approved per-fixture receipts.
 * @param read - Read compact evidence file.
 */
export function addPartialJvmCells(exact,ledger,read)
{
	const {voComment,...pins} = ledger.jvmPartial, load = key=>{const raw=read(key); assert.equal(sha256(raw),pins[key]); return JSON.parse(raw);};
	const base = load("jvm-partial-corpus"), pos = load("jvm-partial-positions");
	assert.equal(base.scope,"partial-jvm-callables-compounds"); assert.equal(pos.scope,"jvm-direct-positions"); assert.equal(pos.base,pins["jvm-partial-corpus"]);
	assert.equal(base.candidate,ledger.candidate); assert.equal(pos.candidate,ledger.candidate);
	assert.equal(base.hosted.runId,48000637237); assert.deepEqual(base.hosted.conclusions,{run: "failure",job: "failure"});
	assert.equal(base.failures.length,1); assert.equal(base.diagnostic.excluded,"structured-callables");
	assert.deepEqual(Object.keys(base.results).sort(),["callables","compounds"]); assert.deepEqual(Object.keys(pos.results).sort(),["callables","compounds"]);
	for(const [fixture,routes] of Object.entries(base.results))
	{
		const facts = pos.results[fixture]; assert.deepEqual(routes.map(r=>r.path),["ordinary-source","reviewed-ir"]);
		assert.deepEqual(facts.routes.map(r=>r.path),routes.map(r=>r.path));
		const expected = fixture==="callables" ? names.map(n=>[kind(n),positions(n)]) : Object.keys(fields).map(s=>[s,["parameter","result","field"]]);
		assert.deepEqual(facts.facts.map(f=>[f.shape,f.positions]),expected);
		for(const [i,r] of routes.entries())
		{
			assert.deepEqual(r.callers.map(h=>h.profile),["java","kotlin"]);
			assert.deepEqual(facts.routes[i],{path: r.path,bindingIr: r.bindingIr,model: r.model,receipt: r.receipt,callers: r.callers.map(c=>c.source)});
			for(const {profile} of r.callers) for(const {shape,positions: ps} of facts.facts) for(const p of ps)
			{
				const id = [profile,shape,r.path,p].join("/"); assert.ok(!exact.has(id));
				exact.set(id,{evidence: "jvm-partial-"+fixture,voComment});
			}
		}
	}
}

/**
 * Join the successful focused retry without replacing evidence from the failed full run.
 *
 * @param exact - Previously accepted cells including the compound suite.
 * @param ledger - Release and byte-digest pins.
 * @param read - Compact receipt reader.
 */
export function addStructuredJvmCells(exact,ledger,read)
{
	const {voComment,...pins}=ledger.jvmStructured;
	const load=key=>{const bytes=read(key); assert.equal(sha256(bytes),pins[key]); return JSON.parse(bytes);};
	const base=load("jvm-structured-corpus"), pos=load("jvm-structured-positions"), fixture="structured-callables";
	assert.equal(base.scope,"direct-jvm-structured"); assert.equal(pos.scope,"jvm-structured-positions");
	assert.equal(base.candidate,ledger.candidate); assert.equal(pos.candidate,ledger.candidate);
	assert.equal(base.hosted.runId,48004411333); assert.equal(base.hosted.artifact.sha256,"91a7d9dca10d340972bf17d91831f75e6baccc9c00ff52bc053417a89fae2327");
	assert.equal(pos.base,pins["jvm-structured-corpus"]); assert.deepEqual(base.failures,[]);
	assert.deepEqual(Object.keys(base.results),[fixture]); assert.deepEqual(Object.keys(pos.results),[fixture]);
	const runs=base.results[fixture], {facts,routes}=pos.results[fixture];
	assert.deepEqual(runs.map(r=>r.path),["ordinary-source","reviewed-ir"]);
	assert.deepEqual(routes,runs.map(r=>({path: r.path,model: r.model,receipt: r.receipt,bindingIr: r.bindingIr,callers: r.callers.map(c=>c.source)})));
	assert.deepEqual(facts.map(f=>[f.shape,f.positions]),structured.map(s=>[s,structuredPositions(s)]));
	for(const r of runs)
	{
		assert.deepEqual(r.callers.map(c=>c.profile),["java","kotlin"]);
		for(const {profile} of r.callers) for(const {shape,positions: ps} of facts) for(const p of ps)
		{
			const id=[profile,shape,r.path,p].join("/");
			if(Object.hasOwn(fields,shape) && ["parameter","result"].includes(p))
			{ assert.equal(exact.get(id)?.evidence,"jvm-partial-compounds"); continue; }
			assert.ok(!exact.has(id)); exact.set(id,{evidence: "jvm-structured-callables",voComment});
		}
	}
}
