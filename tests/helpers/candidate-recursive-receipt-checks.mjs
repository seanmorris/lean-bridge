/** @file A successful C# build cannot substitute for the installed package, second author or original controls. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {addNugetRecursiveCells} from "../../scripts/lib/candidate-nuget-recursive-cells.mjs";
import {addNativeRecursiveCells} from "../../scripts/lib/candidate-native-recursive-cells.mjs";
import {addPhpRecursiveCells} from "../../scripts/lib/candidate-php-recursive-cells.mjs";
import {addWitRecursiveCells} from "../../scripts/lib/candidate-wit-recursive-cells.mjs";
import {addPerlRecursiveCells} from "../../scripts/lib/candidate-perl-recursive-cells.mjs";
import {addZendRecursiveCells} from "../../scripts/lib/candidate-zend-recursive-cells.mjs";
const read=n=>readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/"+n+".json",import.meta.url)),ledger=JSON.parse(read("ledger"));
test("recursive Node and Chromium executions jointly earn twelve PHP-Wasm cells and no native or field cells",()=>{
	const m=new Map();assert.equal(addZendRecursiveCells(m,ledger,read),12);assert.ok([...m.keys()].every(k=>k.startsWith("php-wasm/")&&!k.endsWith("/field")));
	assert.throws(()=>addZendRecursiveCells(m,ledger,read));assert.equal(addZendRecursiveCells(new Map(),{},read),0);
});
test("a native-word PHP caller, missing browser mode, lost library or replaced deployment cannot qualify Zend",()=>{
	for(const change of [r=>{r.rows[0].program.actualPhpBits=64;},r=>r.rows[1].calls.pop(),r=>{delete r.rows[1].libs[Object.keys(r.rows[1].libs)[0]];},r=>{delete r.originals.second.deployments["ordinary-source"];},r=>{r.tools.chromium=r.tools.node;}])
{
		const r=JSON.parse(read("zend-recursive"));change(r);const b=Buffer.from(canonicalJson(r)),m=new Map();
		assert.throws(()=>addZendRecursiveCells(m,{...ledger,zendRecursive: {...ledger.zendRecursive,sha256: sha256(b)}},()=>b));assert.equal(m.size,0);
}
});
test("the 32 installed recursive CPAN selections cover twelve placements, not an independent field",()=>{
	const m=new Map();assert.equal(addPerlRecursiveCells(m,ledger,read),12);
	assert.ok([...m.keys()].every(k=>k.startsWith("perl/")&&!k.endsWith("/field")));assert.throws(()=>addPerlRecursiveCells(m,ledger,read));
	assert.equal(addPerlRecursiveCells(new Map(),{},read),0);
});
test("both Perl install modes, all four interpreters, and both runtime and component XS traces are mandatory",()=>{
	for(const change of [r=>r.rows[1].installs.pop(),r=>{r.rows[0].installs[0].mode="build-xs";},r=>{r.originals.second=r.originals.first;},r=>{delete Object.values(r.originals.first.installRecords)[0].xs.runtime;},r=>{r.programs.recursive=r.programs.acyclic;}])
{
		const r=JSON.parse(read("perl-recursive"));change(r);const b=Buffer.from(canonicalJson(r)),m=new Map();
		assert.throws(()=>addPerlRecursiveCells(m,{...ledger,perlRecursive: {...ledger.perlRecursive,sha256: sha256(b)}},()=>b));assert.equal(m.size,0);
}
});
test("real Wasmtime consumers prove twelve cells without treating a tree arm as a public record field",()=>{
	const m=new Map();assert.equal(addWitRecursiveCells(m,ledger,read),12);assert.ok([...m.keys()].every(k=>k.startsWith("wit-wasi/")&&!k.endsWith("/field")));
	assert.throws(()=>addWitRecursiveCells(m,ledger,read));assert.equal(addWitRecursiveCells(new Map(),{},read),0);
});
test("a changed Wasmtime executable, missing trial, alias caller, library or fault control earns no credit",()=>{
	for(const mutate of [
		r=>{r.rows[0].probes.values.executableSha256=r.rows[0].probes.documentation.executableSha256;}
		, r=>{delete r.rows[1].libraries["lib/libwasmtime.so"];}

		, r=>{r.rows[0].typed.independentResult=false;}
		, r=>r.rows[1].faults.pop()
		, r=>{r.originals.second=r.originals.first;}
		, r=>{r.programs.values=r.programs.boundary;}]){
		const r=JSON.parse(read("wit-recursive"));mutate(r);const raw=Buffer.from(canonicalJson(r)),m=new Map();
		assert.throws(()=>addWitRecursiveCells(m,{...ledger,witRecursive: {...ledger.witRecursive,sha256: sha256(raw)}},()=>raw));assert.equal(m.size,0);
		}
});
test("two Composer modes prove twelve native PHP positions, not two ecosystems or twenty-four positions",()=>{
	const m=new Map();assert.equal(addPhpRecursiveCells(m,ledger,read),12);assert.equal(m.size,12);
	assert.ok([...m.keys()].every(k=>k.startsWith("php-native/")&&!k.endsWith("/field")));
	assert.throws(()=>addPhpRecursiveCells(m,ledger,read));assert.equal(addPhpRecursiveCells(new Map(),{},read),0);
});
test("a substituted Linux probe, duplicated author, missing weak-mode caller or unrelated upload earns no PHP credit",()=>{
	for(const change of [
		r=>{r.probeHeader.linux=r.probeHeader.portable;}
		, r=>{r.rows[0].facts.sites.modes.weak=r.rows[0].facts.sites.modes.strict;}

		, r=>{r.rows[1]=r.rows[0];}
		, r=>{r.originals.second=r.originals.first;}
		, r=>{r.hosted.upload=16255713221;}
		, r=>{r.rows[0].facts.faults[1]=0;}]){
		const r=JSON.parse(read("php-recursive"));change(r);const raw=Buffer.from(canonicalJson(r)),pin={...ledger.phpRecursive,sha256: sha256(raw),hosted: r.hosted},m=new Map();
		assert.throws(()=>addPhpRecursiveCells(m,{...ledger,phpRecursive: pin},()=>raw));assert.equal(m.size,0);
		}
});
test("paired native archive: two real hosts, two routes and no recursive record field",()=>{
	const m=new Map();assert.equal(addNativeRecursiveCells(m,ledger,read),24);
	for(const h of ["c","cpp"])for(const path of ["ordinary-source","reviewed-ir"])
{
		assert.ok(m.has(h+"/alias/"+path+"/callback-parameter"));assert.ok(m.has(h+"/recursive/"+path+"/result"));
		assert.equal(m.has(h+"/recursive/"+path+"/field"),false);
}
	assert.throws(()=>addNativeRecursiveCells(m,ledger,read));assert.equal(addNativeRecursiveCells(new Map(),{},read),0);
});
test("repinning the comparison does not validate substituted native programs, routes or outputs",()=>{
	for(const change of [r=>{r.rows[1]=r.rows[0];},r=>{r.rows[0].stdout=r.rows[1].stdout;},r=>{r.rows[2].contract.recursive.push("field");},r=>{delete r.rows[0].libraries["libgmp.so.10"];},r=>{r.rows[0].archive=r.rows[2].archive;},r=>{delete r.originals.second;} ])
{
		const r=JSON.parse(read("native-recursive"));change(r);const {candidate,verifier,suite,test,rows}=r;r.comparison=sha256(canonicalJson({candidate,verifier,suite,test,rows}));
		const raw=Buffer.from(canonicalJson(r)),pin={...ledger.nativeRecursive,sha256: sha256(raw),comparison: r.comparison,originals: sha256(canonicalJson(r.originals))},m=new Map();
		assert.throws(()=>addNativeRecursiveCells(m,{...ledger,nativeRecursive: pin},()=>raw));assert.equal(m.size,0);
}
});
test("two verified NuGet uploads cover twelve different, non-field positions",()=>{
	const m=new Map();assert.equal(addNugetRecursiveCells(m,ledger,read),12);assert.equal(m.size,12);
	for(const route of ["ordinary-source","reviewed-ir"])for(const pos of ["parameter","result","callback-parameter","callback-result"])assert.ok(m.has("dotnet/recursive/"+route+"/"+pos));
	assert.equal([...m.keys()].filter(k=>k.includes("/alias/")&&k.includes("/callback-")).length,4);assert.ok(![...m.keys()].some(k=>k.endsWith("/field")));
	assert.throws(()=>addNugetRecursiveCells(m,ledger,read));assert.equal(addNugetRecursiveCells(new Map(),{},read),0);
});
test("a rehashed summary cannot replace the installed DLL, source, second trial, or alias control",()=>{
	for(const change of [
		r=>{r.routes[0].package.api["lib/net8.0/LeanBridge.Structured.dll"]=r.routes[1].facts.assembly;}
		, r=>{r.routes[1].facts.sites.contract.aliases.Alias=r.routes[1].facts.sites.contract.aliases.Plain;}
		, r=>{r.routes[0].facts.negative[4].source=r.routes[0].facts.negative[3].source;}
		, r=>{r.routes[0].trials[1]=r.routes[0].trials[0];},r=>{r.routes.reverse();}
		, r=>{r.routes[0].facts.lifetimes.identities=1;},r=>{r.tools.sdk="11.0.100";}
	]){
		const r=JSON.parse(read("nuget-recursive"));change(r);const raw=Buffer.from(canonicalJson(r)),pin={...ledger.nugetRecursive,sha256: sha256(raw)},m=new Map();
		assert.throws(()=>addNugetRecursiveCells(m,{...ledger,nugetRecursive: pin},()=>raw));assert.equal(m.size,0);
	}
});
