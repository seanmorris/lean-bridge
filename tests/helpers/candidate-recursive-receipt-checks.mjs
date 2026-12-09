/** @file A successful C# build cannot substitute for the installed package, second author or original controls. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {addNugetRecursiveCells} from "../../scripts/lib/candidate-nuget-recursive-cells.mjs";
const read=n=>readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/"+n+".json",import.meta.url)),ledger=JSON.parse(read("ledger"));
test("two verified NuGet uploads cover twelve different, non-field positions",()=>{
	const m=new Map();assert.equal(addNugetRecursiveCells(m,ledger,read),12);assert.equal(m.size,12);
	for(const route of ["ordinary-source","reviewed-ir"])for(const pos of ["parameter","result","callback-parameter","callback-result"])assert.ok(m.has("dotnet/recursive/"+route+"/"+pos));
	assert.equal([...m.keys()].filter(k=>k.includes("/alias/")&&k.includes("/callback-")).length,4);assert.ok(![...m.keys()].some(k=>k.endsWith("/field")));
	assert.throws(()=>addNugetRecursiveCells(m,ledger,read));assert.equal(addNugetRecursiveCells(new Map(),{},read),0);
});
test("a rehashed summary cannot replace the installed DLL, source, second trial, or alias control",()=>{
	for(const change of [
		r=>{r.routes[0].package.api["lib/net8.0/LeanBridge.Structured.dll"]=r.routes[1].facts.assembly;},
		r=>{r.routes[1].facts.sites.contract.aliases.Alias=r.routes[1].facts.sites.contract.aliases.Plain;},
		r=>{r.routes[0].facts.negative[4].source=r.routes[0].facts.negative[3].source;},
		r=>{r.routes[0].trials[1]=r.routes[0].trials[0];},r=>{r.routes.reverse();},
		r=>{r.routes[0].facts.lifetimes.identities=1;},r=>{r.tools.sdk="11.0.100";}
	]){
		const r=JSON.parse(read("nuget-recursive"));change(r);const raw=Buffer.from(canonicalJson(r)),pin={...ledger.nugetRecursive,sha256:sha256(raw)},m=new Map();
		assert.throws(()=>addNugetRecursiveCells(m,{...ledger,nugetRecursive:pin},()=>raw));assert.equal(m.size,0);
	}
});
