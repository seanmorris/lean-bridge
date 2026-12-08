/** @file Identify direct C# positions using the compiler's schema and the hashed, executed consumer. */
import assert from "node:assert/strict";
import { callablePrimitives } from "../../tests/helpers/callable-fixture.mjs";
import { sha256 } from "../../src/capsule/node.mjs";

const only=xs=>{assert.equal(xs.length,1); return xs[0];};

/**
 * Register only installed C# positions. Direct option, tuple and result occur in two suites.
 *
 * @param exact - Already accepted complete cell IDs.
 * @param ledger - Release and digest pins.
 * @param read - Reader for committed replay receipts.
 */
export function addNugetCells(exact,ledger,read)
{
	const bytes=read("nuget-corpus"), {voComment,sha256: digest}=ledger.nugetCorpus;
	assert.equal(sha256(bytes),digest);
	const r=JSON.parse(bytes), direct=["parameter","result"], all=[...direct,"callback-parameter","callback-result"];
	assert.equal(r.candidate,ledger.candidate); assert.equal(r.scope,"direct-nuget-corpus"); assert.deepEqual(r.failures,[]);
	assert.equal(r.hosted.runId,48009053988); assert.equal(r.hosted.artifact.sha256,"bbfa5f38dcc83afd59b981c1aa5f6183a3fe486717277c0d6c0684786a6db271");
	const expected={
		callables: callablePrimitives.map(([,s])=>[s,s==="unit" ? [...direct,"callback-result"] : all])
		, compounds: ["option","tuple","result","array"].map(s=>[s,s==="array" ? ["field"] : [...direct,"field"]])
		, "structured-callables": ["array","list","option","result","tuple","record","variant","alias"].map(s=>[s,s==="alias" ? direct : all])
	};
	assert.deepEqual(Object.keys(r.results).sort(),Object.keys(expected)); assert.deepEqual(Object.keys(r.scopes).sort(),Object.keys(expected));
	for(const [fixture,scope] of Object.entries(expected))
	{
		const rows=r.results[fixture]; assert.deepEqual(rows.map(x=>x.path),["ordinary-source","reviewed-ir"]);
		assert.deepEqual(r.scopes[fixture].map(s=>[s.shape,s.positions]),scope);
		assert.equal(r.originals[fixture].first.test,r.originals[fixture].second.test);
		for(const {facts,path} of rows)
		{
			assert.deepEqual([facts.sdk,facts.runtime,facts.fxr],["8.0.424","8.0.30","8.0.30"]); assert.ok(facts.checks>0);
			for(const [shape,ps] of scope) for(const p of ps)
			{
				const id=["dotnet",shape,path,p].join("/");
				if(fixture==="structured-callables" && ["option","tuple","result"].includes(shape) && direct.includes(p))
				{ assert.equal(exact.get(id)?.evidence,"nuget-compounds"); continue; }
				assert.ok(!exact.has(id),id); exact.set(id,{evidence: "nuget-"+fixture,voComment});
			}
		}
	}
}
/**
 * A nested field, callback result and exported return are different observations.
 * The C# source and compiled model are separately bound to each original NuGet install.
 *
 * @param fixture - Candidate suite.
 * @param ir - Compiled binding IR verified against the package.
 * @param caller - Candidate C# consumer source.
 */
export function dotnetPositionFacts(fixture,ir,caller)
{
	const decl=n=>only(ir.declarations.filter(d=>d.name===n)), def=id=>only(ir.types.filter(t=>t.id===id));
	const uses=s=>assert.ok(caller.includes(s),"Missing C# comparison or call: "+s);
	const direct=["parameter","result"], all=[...direct,"callback-parameter","callback-result"];
	if(fixture==="compounds")
	{
		const method=decl("transform"), owner={kind: "named",id: "lean:Compounds.Packet"};
		assert.deepEqual(method.parameters.map(p=>p.type),[owner]); assert.deepEqual(method.result.type,owner);
		const record=def(owner.id); assert.equal(record.kind,"record"); uses("var copied = Api.Transform(packet)");
		uses("Exercise(Api.OptionUint32, Api.ResultUint32, Api.TupleUint32");
		return Object.entries({option: "choice",tuple: "products",result: "nested",array: "rows"}).map(([shape,field])=>{
			const f=only(record.fields.filter(f=>f.name===field)); assert.equal(f.type.constructor,shape); assert.equal(f.type.kind,"apply");
			uses("Same(copied."+field[0].toUpperCase()+field.slice(1)+",");
			if(shape==="array") return {shape,field,record: owner.id,positions: ["field"]};
			const d=decl(shape+"_uint32"); assert.equal(d.parameters.length,1); assert.equal(d.parameters[0].type.constructor,shape);
			assert.deepEqual(d.parameters[0].type,d.result.type);
			return {shape,field,record: owner.id,export: d.id,positions: [...direct,"field"]};
		});
	}
	const primitive=fixture==="callables"; if(!primitive) assert.equal(fixture,"structured-callables");
	const cases=primitive ? callablePrimitives : ["array","list","option","result","tuple","record","variant","alias"].map(s=>[s[0].toUpperCase()+s.slice(1),s]);
	return cases.map(([name,shape])=>{
		const d=decl("call"+name); assert.equal(d.parameters.length,2); const [v,c]=d.parameters;
		assert.deepEqual(v.type,d.result.type); assert.equal(c.ownership,"borrow"); const cb=def(c.type.id); assert.equal(cb.kind,"callback");
		let expected=v.type, positions=all;
		if(primitive)
		{
			assert.deepEqual(v.type,{kind: "primitive",name: shape});
			const suffix=name.replace("UInt","Uint").replace("USize","Usize").replace("ISize","Isize");
			if(shape==="unit")
			{
				uses("Api.CallUnit(value, identity); ++checks;"); uses("Action<Unit> identity = value => { }");
				uses('GetMethod("CallUnit")!.ReturnType == typeof(void)');
				positions=[...direct,"callback-result"];
			}
			else uses("Equal(Api.Call"+suffix+"(value, identity), value)");
			uses("Api.Twice"+suffix+"("); uses("Api.Make"+suffix+"(");
		}
		else
		{
			uses("Same(input, argument, true)"); uses("Same(replacement, output, true)"); uses("Check(invoked == 2)");
			uses('Cases("'+shape+'", StructuredValues.'+(shape==="alias" ? "Record" : name)+", Api.Call"+name+", Api.Twice"+name+", Api.Make"+name+");");
			if(["alias","variant","record"].includes(shape))
			{
				assert.equal(v.type.kind,"named"); const named=def(v.type.id); assert.equal(named.kind,shape);
				if(shape==="alias")
				{
					expected=named.target; assert.equal(def(expected.id).kind,"record"); positions=direct;
				}
			}
			else
			{ assert.equal(v.type.kind,"apply"); assert.equal(v.type.constructor,shape); }
		}
		assert.deepEqual(cb.callable.parameters.map(p=>p.type),[expected]); assert.deepEqual(cb.callable.result.type,expected);
		return {shape,export: d.id,callback: cb.id,positions};
	});
}
