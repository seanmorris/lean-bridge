/** @file Distinguish demonstrated recursive call positions from fields, erased callbacks and unexercised boundaries. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {jvmRecursivePositions} from "../../scripts/lib/candidate-jvm-recursive.mjs";
import {addJvmRecursiveFieldCells,jvmRecursiveFieldKeys} from "../../scripts/lib/candidate-jvm-recursive-field-cells.mjs";
import {addJvmNestedAliasCells,addJvmRecursiveCells} from "../../scripts/lib/candidate-jvm-recursive-cells.mjs";
import {nestedAliasCallbacks} from "../../scripts/lib/candidate-nested-alias.mjs";
import {checkPortableRecursiveResult,portableRecursiveContract,recursiveBoundary} from "../../scripts/lib/candidate-portable-recursive.mjs";
import {checkRecursiveTrace,qualifyPortableRecursive} from "../../scripts/lib/candidate-portable-recursive-replay.mjs";
import {addPortableRecursiveCells} from "../../scripts/lib/candidate-portable-recursive-cells.mjs";
import {addPortableAliasCells} from "../../scripts/lib/candidate-portable-alias-cells.mjs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {nativeRecursiveCallableReviewedIr} from "./native-recursive-callable-fixture.mjs";

const source=p=>readFileSync(new URL("../fixtures/structured-callable-consumers/"+p+"-recursive."+(p==="java"?"java":"kt"),import.meta.url),"utf8");
const review=nativeRecursiveCallableReviewedIr(),positions=["parameter","result","callback-parameter","callback-result"];
test("recursive field credit requires both Maven routes, both installed clients and exact original artifacts",()=>{
	const read=n=>readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/"+n+".json",import.meta.url));
	const ledger=JSON.parse(read("ledger")),r=JSON.parse(read("jvm-recursive-field")),map=new Map();
	const keys=["ordinary-source","reviewed-ir"].flatMap(route=>["java","kotlin"].map(lang=>[lang,"recursive",route,"field"].join("/")));
	assert.equal(addJvmRecursiveFieldCells(map,{},read),0);assert.equal(addJvmRecursiveFieldCells(map,ledger,read),4);
	assert.deepEqual([...map.keys()],keys);const collision=new Map([[keys.at(-1),true]]);
	assert.throws(()=>addJvmRecursiveFieldCells(collision,ledger,read));assert.equal(collision.size,1);
	for(const change of [x=>{x.hosted.uploads["ordinary-source"].id=x.hosted.uploads["reviewed-ir"].id;}
		, x=>{delete x.routes["ordinary-source"].semantic.observations.kotlin;}
		, x=>{x.inputs.sites[0].position="parameter";}
		, x=>{x.routes["reviewed-ir"].semantic.package.artifacts.pop();}
		, x=>{x.routes["reviewed-ir"].semantic.observations.java.results={};}
		, x=>{x.routes["ordinary-source"].semantic.observations.kotlin.source="0".repeat(64);}]) {
		const bad=structuredClone(r);change(bad);assert.throws(()=>jvmRecursiveFieldKeys(bad));
		}
});
test("portable alias credit requires both original packages, both Python floors, relocated controls and the Rust refusals",()=>{
	const read=n=>readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/"+n+".json",import.meta.url)),ledger=JSON.parse(read("ledger")),name="portable-alias",m=new Map();
	assert.equal(addPortableAliasCells(m,ledger,read),12);assert.ok([...m.keys()].every(k=>/\/alias\/(ordinary-source|reviewed-ir)\/callback-(parameter|result)$/u.test(k)));assert.throws(()=>addPortableAliasCells(m,ledger,read));
	const parent=JSON.parse(read("portable-recursive"));
	for(const change of [b=>{b.runs.python.pop();},b=>{b.runs.python[0].resolvedOffline=false;},b=>{b.runs.ruby.observations.pop();},b=>{for(const o of b.runs.ruby.observations)o.outputs[1]="0\n";},b=>{b.runs.rust.probes.result.diagnostic=null;},b=>{b.archiveSet=parent.routes[1].receipt;},b=>{b.originalUpload=parent.hosted.uploads.reviewed;}])
	{
		const r=JSON.parse(read(name)),b=r.routes[0],from=parent.routes[0];change(b);
		const {route,originalUpload,archiveSet,runs,unavailable}=b;
		b.comparison=sha256(canonicalJson({schemaVersion: 1,candidate: r.candidate,verifier: r.verifier,route,parent: r.parent,originalUpload,archiveSet,contract: from.contract,tools: from.tools,runs,unavailable}));
		const raw=canonicalJson(r),pin={...ledger.portableAlias,sha256: sha256(raw)},out=new Map();assert.throws(()=>addPortableAliasCells(out,{...ledger,portableAlias: pin},n=>n===name?raw:read(n)));assert.equal(out.size,0);
	}
});
test("portable recursive receipt adds only its installed tree positions, never its alias controls or a standalone field",()=>{
	const read=n=>readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/"+n+".json",import.meta.url)),l=JSON.parse(read("ledger")),name="portable-recursive",m=new Map();
	assert.equal(addPortableRecursiveCells(m,l,read),24);assert.ok([...m.keys()].every(k=>k.split("/")[1]==="recursive" && !k.endsWith("/field")));assert.throws(()=>addPortableRecursiveCells(m,l,read));
	for(const change of [r=>{r.routes[1].rows.python.runs[1].version="3.11.18";},r=>{r.routes[1].rows.ruby.runs[0].observations.pop();},r=>{r.routes[0].contract.recursive.push("field");},r=>{r.routes[0].rows.rust.vendor=r.routes[1].rows.ruby;},r=>{r.qualified.pop();}])
	{
		const r=JSON.parse(read(name));change(r);const b=canonicalJson(r),pin={...l.portableRecursive,sha256: sha256(b)},out=new Map();
		assert.throws(()=>addPortableRecursiveCells(out,{...l,portableRecursive: pin},n=>n===name?b:read(n)));assert.equal(out.size,0);
	}
});
test("recursive replay does not substitute a successful library build or a different placed caller",()=>{
	const facts={archive: "pkg",source: "original",bounds: "bounds",support: {"ruby-values.rb": "support"}};
	const obs=[false,true].map(relocated=>({relocated,outputs: ['{"checks":379}',recursiveBoundary]})),t={...facts,interpreter: "b".repeat(64),observations: obs};
	checkRecursiveTrace("ruby",t,facts);for(const mutate of [x=>{x.observations.shift();},x=>{x.observations[1].outputs[1]="0\n";},x=>{delete x.support;},x=>{x.archive="different";}])
	{const bad=structuredClone(t);mutate(bad);assert.throws(()=>checkRecursiveTrace("ruby",bad,facts));}
	const hosts=["python","ruby","rust"],routes=["ordinary","reviewed"].map(route=>({
		route
		, tree: route
		, receipt: route
		, model: route
		, comparison: route
		, unavailable: []
		, rows: Object.fromEntries(hosts.map(h=>[h,{runs: [route+h]}]))
		, archives: hosts.map(h=>[{sha256: route+h}])
	}));
	assert.deepEqual(qualifyPortableRecursive(routes,"success"),hosts);
	delete routes[1].rows.rust.runs;routes[1].unavailable=["rust"];assert.deepEqual(qualifyPortableRecursive(routes,"failure"),["python","ruby"]);
	assert.throws(()=>qualifyPortableRecursive(routes,"success"));routes[1].archives=routes[0].archives;assert.throws(()=>qualifyPortableRecursive(routes,"failure"));
});
test("portable recursive coverage follows both callback edges and the observed host-specific original outputs",()=>{
	const c=portableRecursiveContract(review);assert.deepEqual(c.recursive,positions);assert.deepEqual(c.aliases,nestedAliasCallbacks(review));
	const tree=structuredClone(review);tree.types.find(t=>t.id===c.tree).cases[1].fields[0].type.arguments[0]={kind: "primitive",name: "nat"};assert.throws(()=>portableRecursiveContract(tree));
	const cb=structuredClone(review);cb.types.find(t=>t.id===c.borrowed).callable.result.type={kind: "primitive",name: "nat"};assert.throws(()=>portableRecursiveContract(cb));
	assert.equal(recursiveBoundary,"0,0,1\n1361129467683753853853498429727072845831,1361129467683753853853498429727072845831,1361129467683753853853498429727072845832\n");
	checkPortableRecursiveResult("python",'{"checks":925,"calls":720,"rejected":508}');checkPortableRecursiveResult("ruby",'{"checks":379}');checkPortableRecursiveResult("rust","recursive-rust-ok:2349\n");
	assert.throws(()=>checkPortableRecursiveResult("python",'{"checks":925,"calls":720,"rejected":0}'));assert.throws(()=>checkPortableRecursiveResult("rust","recursive-rust-ok:2348\n"));
});
test("the alias and plain callback are not interchangeable, even inside Array (Option _)",()=>{
	const ids=nestedAliasCallbacks(review);assert.notEqual(ids.Alias,ids.Plain);
	for(const side of ["parameter","result"])
	{
		const ir=structuredClone(review),cb=ir.types.find(t=>t.id===ids.Alias).callable;
		(side==="parameter"?cb.parameters[0]:cb.result).type.arguments[0].arguments[0].id="lean:Structured.Payload";
		assert.throws(()=>nestedAliasCallbacks(ir));
	}
});
test("eight Maven alias positions require the original archives, distinct interfaces and the wrong-return compiler control",()=>{
	const read=n=>readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/"+n+".json",import.meta.url)),l=JSON.parse(read("ledger")),suite="jvm-nested-alias",base=new Map();
	addJvmRecursiveCells(base,l,read);const m=new Map(base);assert.equal(addJvmNestedAliasCells(m,l,read),8);assert.throws(()=>addJvmNestedAliasCells(m,l,read));
	assert.throws(()=>addJvmNestedAliasCells(new Map(),l,read));assert.ok(![...m.keys()].some(k=>k.endsWith("/field")));
	for(const change of [x=>{x.aliases.java.interfaces.Alias=x.aliases.java.interfaces.Plain;},x=>{x.aliases.kotlin.codes=[];},x=>{x.aliases.java.archive=x.pom;},x=>{x.aliases.java.positions.push("field");},x=>{x.receipt=x.runtime;}])
	{
		const r=JSON.parse(read(suite));change(r.routes[1]);const b=canonicalJson(r),pin={...l.jvmNestedAlias,sha256: sha256(b)},out=new Map(base);
		assert.throws(()=>addJvmNestedAliasCells(out,{...l,jvmNestedAlias: pin},n=>n===suite?b:read(n)));assert.deepEqual(out,base);
	}
});
test("the genuine Maven receipt counts sixteen positions and rejects duplicate or substituted evidence",()=>{
	const read=name=>readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/"+name+".json",import.meta.url));
	const ledger=JSON.parse(read("ledger")),map=new Map();
	assert.equal(addJvmRecursiveCells(map,ledger,read),16);assert.equal(map.size,16);
	assert.ok([...map.keys()].every(k=>!k.endsWith("/field")));assert.throws(()=>addJvmRecursiveCells(map,ledger,read));
	for(const mutate of [
		row=>{row.callers.java.positions.push("field");}
		, row=>{row.callers.kotlin.refusals=0;}
		, row=>{row.callers.java.program=row.callers.kotlin.program;}
		, row=>{row.tree="0".repeat(64);}
		, row=>{row.observations.java=row.observations.kotlin;}
	]) {
		const r=JSON.parse(read("jvm-recursive"));mutate(r.routes[1]);const raw=Buffer.from(canonicalJson(r));
		const meta=structuredClone(ledger),untouched=new Map();meta.jvmRecursive.sha256=sha256(raw);
		assert.throws(()=>addJvmRecursiveCells(untouched,meta,()=>raw));assert.equal(untouched.size,0);
	}
});
test("recursive positions require a genuine recursive tree on both sides of the callback",()=>{
	for(const host of ["java","kotlin"]) assert.deepEqual(jvmRecursivePositions(review,host,source(host)),positions);
	const sourceJava=source("java");
	for(const change of [
		t=>{t.cases[1].fields[0].type.arguments[0]={kind: "primitive",name: "nat"};}
		, (t,d)=>{d.parameters[0].type={kind: "named",id: "lean:Structured.Packet"};}
		, (t,d)=>{d.result.type={kind: "primitive",name: "unit"};}
		, (t,d,c)=>{c.callable.parameters[0].type={kind: "primitive",name: "bool"};}
		, (t,d,c)=>{c.callable.result.type={kind: "primitive",name: "bool"};}
		, (t,d)=>{d.parameters[1].ownership="copy";}
	]) {
		const graph=structuredClone(review),method=graph.declarations.find(d=>d.name==="callRecursive");
		change(graph.types.find(t=>t.id==="lean:Structured.Tree"),method,graph.types.find(t=>t.id===method.parameters[1].type.id));
		assert.throws(()=>jvmRecursivePositions(graph,"java",sourceJava));
	}
});

test("recursive receipt requires the matching public caller, changed result and rejected boundaries",()=>{
	for(const host of ["java","kotlin"])
	{
		const src=source(host),java=host==="java";
		for(const marker of java?["return replacement;","check(actual.equals(replacement));","Api.callRecursive(cyclic,","Api.makeRecursive(tooDeep)","check(error == marker);"]:["System.gc(); replacement","verify(actual == replacement)","Api.callRecursive(cyclic)","Api.makeRecursive(deep)","verify(error === marker)"])
		{assert.ok(src.includes(marker));assert.throws(()=>jvmRecursivePositions(review,host,src.replaceAll(marker,"")));}
		assert.throws(()=>jvmRecursivePositions(review,java?"kotlin":"java",src));
	}
});
