/** @file Qualify direct export positions, distinct from the borrowed callback argument and its result. */
import assert from "node:assert/strict";
import { sha256 } from "../../src/capsule/node.mjs";

export const exportGroups = {
	callables: ["Char","USize","ISize"]
	, "structured-callables": ["List","Option","Result","Tuple","Alias","Variant","Recursive"]
};
const named = {Alias: "Alias",Variant: "Packet",Recursive: "Tree"};
const hosts = ["node-javascript","node-typescript","browser-javascript","browser-react","browser-worker"];
const routes = ["ordinary-source","reviewed-ir"];
const one = rows=>{ assert.equal(rows.length,1); return rows[0]; };

/**
 * Inspect actual public declarations and the shipped binding IR. A host spelling such as
 * number or ReadonlyArray does not distinguish Lean's word sizes or List from Array.
 *
 * @param ir - Binding IR read from the component archive itself.
 * @param declarations - The installed package's TypeScript declarations.
 * @param fixture - Reviewed callable consumer.
 */
export function inspectExportPositions(ir,declarations,fixture)
{
	const type = id=>one(ir.types.filter(t=>t.id===id)), names = exportGroups[fixture];
	assert.ok(names);
	return names.map(name=>{
		const shape = name.toLowerCase(), method = "call"+name;
		const d = one(ir.declarations.filter(d=>d.name===method));
		assert.equal(d.parameters.length,2);
		assert.equal(d.parameters[0].ownership,"copy"); assert.equal(d.result.ownership,"copy");
		assert.equal(d.parameters[1].ownership,"borrow");
		const t = d.parameters[0].type; assert.deepEqual(d.result.type,t);
		if(fixture==="callables") assert.deepEqual(t,{kind: "primitive",name: shape});
		else if(!Object.hasOwn(named,name))
{ assert.equal(t.kind,"apply"); assert.equal(t.constructor,shape); }
		else
		{
			assert.deepEqual(t,{kind: "named",id: "lean:Structured."+named[name]});
			const def = type(t.id);
			if(name==="Alias")
			{
				assert.equal(def.kind,"alias"); assert.deepEqual(def.target,{kind: "named",id: "lean:Structured.Payload"});
				assert.equal(type(def.target.id).kind,"record");
			}
			else if(name==="Variant")
			{
				assert.equal(def.kind,"variant"); assert.deepEqual(def.cases.map(c=>c.name),["empty","payload","counts"]);
			}
			else
			{
				assert.equal(def.kind,"variant");
				const branch = one(def.cases.filter(c=>c.name==="branch"));
				assert.deepEqual(one(branch.fields).type,{kind: "apply",constructor: "array",arguments: [t]});
			}
		}
		const signature = one(declarations.split("\n").filter(line=>line.startsWith("export declare function "+method+"(")));
		const m = signature.match(/\((\w+): (.+), (\w+): (Callback[0-9a-f]+)\): (.+);$/u);
		assert.ok(m && m[2]===m[5]); assert.deepEqual([m[1],m[3]],d.parameters.map(p=>p.name));
		assert.deepEqual(d.parameters[1].type,{kind: "named",id: "bridge:"+m[4]});
		if(Object.hasOwn(named,name)) assert.equal(m[2],named[name]);
		if(fixture==="callables") assert.equal(m[2],name==="Char" ? "string" : "number");
		return {shape,method,argument: t,signature};
	});
}

/**
 * Register only top-level parameter/result cells from the original host executions and
 * their separately type-checked callers. No callback, field or nested leaf implied.
 *
 * @param exact - Mutable map keyed by full candidate inventory cell.
 * @param ledger - Pinned candidate and receipt checksums.
 * @param read - Load compact accepted evidence.
 */
export function addNpmExportCells(exact,ledger,read)
{
	const evidence = "npm-export-positions", pin = ledger.npmExportPositions;
	const load = (key,hash)=>{ const raw = read(key); assert.equal(sha256(raw),hash); return JSON.parse(raw); };
	const r = load(evidence,pin.sha256), base = load("npm-direct-corpus",ledger.npmDirectCorpus["npm-direct-corpus"]);
	const strict = load("npm-strict-callbacks",ledger.npmDirectCorpus["npm-strict-callbacks"]);
	assert.equal(r.schemaVersion,1); assert.equal(r.scope,evidence);
	assert.equal(r.candidate,ledger.candidate); assert.equal(r.candidate,base.candidate); assert.equal(r.candidate,strict.candidate);
	assert.equal(r.hostedZip,base.hosted.artifact.sha256); assert.deepEqual(base.hosted,strict.hosted);
	assert.deepEqual(Object.keys(r.results).sort(),Object.keys(exportGroups).sort());
	for(const [fixture,names] of Object.entries(exportGroups))
	{
		assert.deepEqual(r.results[fixture].map(row=>row.path),routes);
		for(const [i,row] of r.results[fixture].entries())
		{
			const b = base.results[fixture][i], s = strict.results[fixture][i];
			assert.deepEqual([row.path,row.component,row.jsConsumer],[b.path,b.component,b.consumerSha256]);
			assert.deepEqual([row.path,row.component,row.declarations,row.tsConsumer],[s.path,s.component,s.declarationsSha256,s.sourceSha256]);
			assert.match(row.ir,/^[a-f0-9]{64}$/u);
			assert.deepEqual(row.exports.map(e=>e.method),names.map(name=>"call"+name));
			for(const [j,{shape}] of row.exports.entries())
			{
				assert.equal(shape,names[j].toLowerCase());
				assert.ok(one(s.result.filter(o=>o.name===shape)).valid>=2);
				for(const host of hosts) for(const position of ["parameter","result"])
				{
					const id = [host,shape,row.path,position].join("/");
					assert.ok(!exact.has(id),"Overlapping direct export: "+id);
					exact.set(id,{evidence,voComment: pin.voComment});
				}
			}
		}
	}
}
