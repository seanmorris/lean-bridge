/** @file A direct alias argument, a nonrecursive array or a caller that skips the plain control cannot replace this C# witness. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {nativeRecursiveCallableReviewedIr,nativeRecursiveCallableExports,nativeRecursiveCallableArities} from "./native-recursive-callable-fixture.mjs";
import {dotnetRecursiveSites} from "../../scripts/lib/candidate-dotnet-recursive.mjs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {checkRecursiveNugetCapture,recursiveNugetControl} from "../../scripts/lib/repaired-nuget-recursive-builds.mjs";
import {checkRecursiveNugetEvents,checkRecursiveNugetNegatives} from "../../scripts/lib/candidate-dotnet-recursive-replay.mjs";
const get=p=>readFileSync(p);
test("only captures for the right recursive C# release, cache policy and independent roots can qualify",async()=>{
	const control=await recursiveNugetControl(),digest=v=>sha256(canonicalJson(v)),roots=new Set();
	for(const row of control.routes)
{
		const {route,facts,package: {runtime}}=row,ordinary=route==="ordinary-source";
		const cfg={
			schemaVersion: 1
			, modules: ["Structured"]
			, targets: {nuget: {name: "Lean.Structured",version: "1.0.0"}}
		,
			...ordinary?{arities: nativeRecursiveCallableArities,exports: nativeRecursiveCallableExports}:{}};
		const c={
			route
			, author: sha256(route+" author")
			, output: sha256(route+" output")
			, cache: {policy: "off",directory: null}
			, config: digest(cfg)
			, review: ordinary?null:digest(nativeRecursiveCallableReviewedIr())
			, tree: row.tree
			, model: facts.model
			, binding: facts.binding
			, runtime
			, receipt: facts.receipt
			, archive: facts.archive};
		const check=(v,f=facts,s=new Set())=>checkRecursiveNugetCapture(v,route,f,runtime,row,s);
		check(c,facts,roots);assert.throws(()=>check(c,facts,roots));
		for(const edit of [{archive: sha256("different nupkg")},{author: c.output},{config: c.model},{review: c.tree},{cache: {policy: "on",directory: null}}])assert.throws(()=>check({...c,...edit}));
		assert.throws(()=>check(c,{...facts,negative: facts.negative.slice(1)}));
}
	assert.equal(roots.size,4);
});
test("C# recursive and nested-alias sites match the independently reviewed contract",()=>{
	const ir=nativeRecursiveCallableReviewedIr(),s=dotnetRecursiveSites(ir,get);
	assert.deepEqual(s.contract.recursive,["parameter","result","callback-parameter","callback-result"]);assert.notEqual(s.contract.aliases.Alias,s.contract.aliases.Plain);
	for(const edit of [x=>{x.types.find(t=>t.id==="lean:Structured.Tree").cases[1].fields[0].type.arguments[0]={kind: "primitive",name: "nat"};}
		, x=>{const ds=x.declarations;ds.find(d=>d.name==="callNestedAlias").parameters[1].type=ds.find(d=>d.name==="callNestedPlain").parameters[1].type;}]){
		const bad=structuredClone(ir);edit(bad);assert.throws(()=>dotnetRecursiveSites(bad,get));
		}
	assert.throws(()=>dotnetRecursiveSites(ir,p=>get(p).toString().replaceAll("Api.CallNestedPlain","Api.CallNestedAlias")));
});
test("NuGet replay requires ordered, route-specific trials and the pinned SDK executable",()=>{
	const [first,second,comparison,dotnet]=["first","second","comparison","CLI"].map(s=>sha256(s));
	const prefix="ordinary-source",tools={sdk: "8.0.424",dotnet},events=[dotnet+"  /home/runner/work/_temp/vo1224-recursive-dotnet/dotnet",prefix+"/first recursive NuGet trial "+first,prefix+"/second recursive NuGet trial "+second,prefix+" recursive NuGet comparison "+comparison];
	const check=(e,t=tools)=>checkRecursiveNugetEvents(prefix,e,[first,second],comparison,t);
	check(events);
	for(const e of [[events[0],events[2],events[1],events[3]],events.map(s=>s.replace(prefix,"reviewed-ir")),[...events,events[2]],events.map(s=>s.replace("vo1224-recursive-dotnet","shared"))])assert.throws(()=>check(e));
	assert.throws(()=>check(events,{...tools,sdk: "11.0.100"}));
});
test("all negative C# programs must be the original statements compiled against the installed DLL",()=>{
	const dll=sha256("installed DLL"),unit=s=>"using LeanBridge.Structured; static class Invalid { static void Test() { "+s+" } }\n";
	const cases=Array.from({length: 10},(_,i)=>({name: "bad-"+i,statement: "Invalid("+i+");"}));
	const source=cases.map(({name,statement})=>"['"+name+"', '"+statement+"', ['CS0029', 'CS1662']]").join("\n");
	const report={sdk: "8.0.424",namedArgumentsCompile: true,assemblySha256: dll,rejected: cases.map(c=>({name: c.name,sourceSha256: sha256(unit(c.statement)),codes: ["CS0029","CS1662"]}))};
	checkRecursiveNugetNegatives(source,report,dll);
	assert.throws(()=>checkRecursiveNugetNegatives(source.replace("Invalid(8)","Invalid(9)"),report,dll));
	assert.throws(()=>checkRecursiveNugetNegatives(source,{...report,rejected: report.rejected.slice(1)},dll));
	assert.throws(()=>checkRecursiveNugetNegatives(source,report,sha256("uninstalled DLL")));
});
