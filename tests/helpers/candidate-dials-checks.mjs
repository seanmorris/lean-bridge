/** @file Require Java and Kotlin Dials calls on both author routes. */
import assert from "node:assert/strict";
import test from "node:test";
import {dialsSites} from "../../scripts/lib/candidate-dials.mjs";
import {rubyCursorBoundary,dialsRoutes} from "../../scripts/lib/candidate-dials.mjs";
import {rubyDialsOrder,checkDialsInstall} from "../../scripts/lib/candidate-dials-replay.mjs";
import {sha256} from "../../src/capsule/node.mjs";
import {readFileSync} from "node:fs";
import {rubyImmediateKeys,addRubyImmediateCells} from "../../scripts/lib/candidate-ruby-immediate-cells.mjs";
import {checkDialsCargoGraph,dialsCratePair,rustCursorLine} from "../../scripts/lib/candidate-rust-immediate-install.mjs";
import {checkRustDialsInstall} from "../../scripts/lib/candidate-rust-dials-archive.mjs";
import {checkPhpDialsRuns,phpDialsBoundary,phpDialsPackage} from "../../scripts/lib/candidate-php-immediate-install.mjs";
import {rustImmediateKeys,addRustImmediateCells} from "../../scripts/lib/candidate-rust-immediate-cells.mjs";
import {checkPhpDialsInstall} from "../../scripts/lib/candidate-php-dials-archive.mjs";
import {phpImmediateKeys,addPhpImmediateCells} from "../../scripts/lib/candidate-php-immediate-cells.mjs";
import {jvmImmediateKeys,addJvmImmediateCells} from "../../scripts/lib/candidate-jvm-immediate-cells.mjs";

test("Maven credits only the Java and Kotlin signatures witnessed by both author routes",()=>{
	const read=n=>readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/"+n+".json",import.meta.url)),r=JSON.parse(read("jvm-immediate")),ledger=JSON.parse(read("ledger"));
	const keys=dialsRoutes.flatMap(route=>["java","kotlin"].map(lang=>[lang,"iterator",route,"signature"].join("/")));
	assert.deepEqual(jvmImmediateKeys(r),keys);
	const exact=new Map();assert.equal(addJvmImmediateCells(exact,{},()=>assert.fail()),0);
	assert.equal(addJvmImmediateCells(exact,ledger,read),4);assert.deepEqual([...exact.keys()],keys);
	const collision=new Map([[keys.at(-1),"existing"]]);assert.throws(()=>addJvmImmediateCells(collision,ledger,read));assert.deepEqual([...collision],[[keys.at(-1),"existing"]]);
	for(const change of [
		v=>{delete v.reinstalled["ordinary-source"].observations.Kotlin;}
		, v=>{v.reinstalled["reviewed-ir"].observations.Java.shutdown.state="open";}
		, v=>{v.routes["ordinary-source"].trials[1].semantic.sites[3].protocol.next="Dials.next";}
		, v=>{v.hosted.job=ledger.jvmImmediate.verification.job;}
		, ...[".jar",".pom"].map(ext=>v=>{v.routes["reviewed-ir"].trials[0].semantic.package.artifacts.find(a=>a.path.endsWith(ext)).sha256="a".repeat(64);})]){
		const bad=structuredClone(r);change(bad);assert.throws(()=>jvmImmediateKeys(bad));
		}
});

test("native PHP credits each author route once and never credits the PHP-Wasm profile",()=>{
	const read=n=>readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/"+n+".json",import.meta.url)),r=JSON.parse(read("php-immediate")),l=JSON.parse(read("ledger"));
	const keys=dialsRoutes.map(x=>"php-native/iterator/"+x+"/signature"),exact=new Map();assert.deepEqual(phpImmediateKeys(r),keys);
	assert.equal(addPhpImmediateCells(exact,{},()=>assert.fail()),0);assert.equal(addPhpImmediateCells(exact,l,read),2);assert.deepEqual([...exact.keys()],keys);
	for(const mutate of [v=>{v.reinstalled["ordinary-source"].observations.shutdown.state="open";},v=>{v.routes["reviewed-ir"].trials.reverse();},v=>{v.hosted.uploads["ordinary-source"].id=v.hosted.uploads["reviewed-ir"].id;}])
{
		const bad=structuredClone(r);mutate(bad);assert.throws(()=>phpImmediateKeys(bad));
}
});

test("Cargo credits only two signatures, after the ordered independent builds and a separate install",()=>{
	const read=n=>readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/"+n+".json",import.meta.url));
	const r=JSON.parse(read("rust-immediate")),l=JSON.parse(read("ledger")),exact=new Map(),keys=dialsRoutes.map(x=>"rust/iterator/"+x+"/signature");
	assert.deepEqual(rustImmediateKeys(r),keys);assert.equal(addRustImmediateCells(exact,{},()=>assert.fail()),0);
	assert.equal(addRustImmediateCells(exact,l,read),2);assert.deepEqual([...exact.keys()],keys);
	for(const f of [v=>{v.routes["ordinary-source"].trials.pop();},v=>{v.reinstalled["reviewed-ir"].runs.original.state="open";},v=>{v.hosted.run=l.rustImmediate.verification.run;}])
{
		const bad=structuredClone(r);f(bad);assert.throws(()=>rustImmediateKeys(bad));
}
});

test("native PHP immediate observations include process shutdown and distinguish two Unit items from exhaustion",()=>{
	const inputs={client: "original",boundary: "boundary"},original={source: sha256(inputs.client),stdout: "",state: "closed"};
	const result={iterate: {...original},shutdown: {...original},boundary: {source: sha256(inputs.boundary),stdout: JSON.stringify(phpDialsBoundary)+"\n",state: "closed"}};
	checkPhpDialsRuns(result,inputs);
	for(const mutate of [
		x=>{delete x.shutdown;}
		, x=>{x.shutdown.state="open";}
		, x=>{x.boundary.stdout=x.boundary.stdout.replace("[null,null]","[]");}

		, x=>{x.boundary.source=x.iterate.source;}
		, x=>{x.boundary.stdout=x.boundary.stdout.replace("checkedNext","checked");}]){
		const bad=structuredClone(result);mutate(bad);assert.throws(()=>checkPhpDialsRuns(bad,inputs));
		}
	const pkg={
		role: "component"
		, target: "php-native"
		, ecosystem: "composer"
		, profile: "native-php-io-v1"
		, name: "example/dials"
		, version: "1.0.0"
		, runtimeDelivery: "embedded"
		, requires: []
		, artifacts: [{path: "archives/example-dials-1.0.0-linux-x86_64.zip",sha256: sha256("zip"),bytes: 100}]};
	assert.deepEqual(phpDialsPackage([pkg]),{package: pkg});assert.throws(()=>phpDialsPackage([{...pkg,target: "php-wasm"}]));
	const archive={package: pkg,inner: sha256("embedded"),publicApi: sha256("PHP facade"),dist: "1".repeat(40)};
	const expected={
		archive: pkg.artifacts[0].sha256
		, inner: archive.inner
		, publicApi: archive.publicApi
		, tools: {version: "8.3.30",composerVersion: "Composer version 2.7",php: sha256("php"),composer: sha256("composer")}
		, resolved: [{name: "brick/math",version: "1.0.0",shasum: "a".repeat(40)},{name: pkg.name,version: "1.0.0",shasum: archive.dist}]
		, observations: result};
	checkPhpDialsInstall(expected,archive,inputs);
	for(const mutate of [v=>v.resolved.pop(),v=>{v.resolved[1].shasum="b".repeat(40);},v=>{v.inner=v.publicApi;},v=>{v.tools.version="8.0.0";}])
{
		const bad=structuredClone(expected);mutate(bad);assert.throws(()=>checkPhpDialsInstall(bad,archive,inputs));
}
});

test("a Cargo iterator observation binds both consumers, public API bytes, and every locked registry input",()=>{
	const source="registry+https://github.com/rust-lang/crates.io-index",runtime="lean-bridge-task-runtime",provider={name: runtime,version: "1.0.0-r"+sha256("support")};
	const component={name: "dials",version: "1.0.0",artifacts: [{sha256: sha256("crate")}]},inputs={client: "frozen",boundary: "boundary"};
	const dependencies=[{...provider,source,checksum: sha256("runtime")}],publicApi=sha256("public"),hashes={runtime: sha256("rt inner"),component: sha256("app inner")};
	const crates={pair: {component,provider},publicApi,dependencies,hashes};
	const i={
		tool: "cargo 1.90.0 (pinned)"
		, rustc: "rustc 1.90.0 (pinned)"
		, manifest: sha256("manifest")
		, lock: sha256("lock")
		, publicApi
		, inner: hashes
		, resolved: [...dependencies,{name: "dials",version: "1.0.0",source,checksum: component.artifacts[0].sha256}]
		, graph: {direct: ["dials"],componentDependencies: [runtime,"num-bigint","sha2"],provider: {...provider,features: [],dependencies: []}}
		, runs: {original: {client: sha256(inputs.client),stdout: "",state: "closed"},boundary: {client: sha256(inputs.boundary),stdout: rustCursorLine,state: "closed"}}};
	checkRustDialsInstall(i,crates,inputs);
	for(const mutate of [
		x=>{x.runs.original.state="open";}
		, x=>{x.runs.boundary.stdout="";}
		, x=>{x.runs.original.client=x.runs.boundary.client;}
		, x=>{x.resolved[0].checksum=sha256("other");}

		, x=>{x.resolved.pop();}
		, x=>{x.publicApi=sha256("other");}
		, x=>{x.graph.provider.features.push("async");}]){
		const bad=structuredClone(i);mutate(bad);assert.throws(()=>checkRustDialsInstall(bad,crates,inputs));
		}
});

test("a normal Dials consumer gets the exact runtime through Cargo without async features or direct wiring",()=>{
	const runtime="lean-bridge-task-runtime",source="registry+https://github.com/rust-lang/crates.io-index",support="a".repeat(64);
	const component={name: "dials",version: "1.0.0"},provider={name: runtime,version: "1.0.0-r"+support};
	const pkgs=[{id: "user",name: "dials-user",dependencies: [{name: "dials"}]},...[[component.name,component.version],[runtime,provider.version],["num-bigint","0.4.6"],["sha2","0.10.9"]].map(([name,version])=>({id: name,name,version,source}))];
	const graph={packages: pkgs,resolve: {root: "user",nodes: [{id: "user",deps: [{pkg: "dials"}]},{id: "dials",deps: [{pkg: "sha2"},{pkg: runtime},{pkg: "num-bigint"}]},{id: runtime,deps: [],features: []}]}};
	assert.deepEqual(checkDialsCargoGraph(graph,component,provider).componentDependencies,[runtime,"num-bigint","sha2"]);
	for(const mutate of [g=>g.packages[0].dependencies.push({name: runtime}),g=>g.resolve.nodes[1].deps.shift(),g=>g.resolve.nodes[2].features.push("async"),g=>{g.packages[2].source=null;},g=>{g.packages[2].version="0.1.0";}])
{
		const bad=structuredClone(graph);mutate(bad);assert.throws(()=>checkDialsCargoGraph(bad,component,provider));
}
	const packages=[component,provider].map((p,i)=>({...p
		, role: i?"runtime":"component"
		, profile: "native-rust-io-v1"
		, target: "cargo"
		, ecosystem: "cargo"
		, runtimeIdentity: support
		, runtimeDelivery: i?"provided":"dependency"
		, requires: i?[]:[{ecosystem: "cargo",...provider}]
		, artifacts: [{path: "archives/"+p.name+"-"+p.version+".crate",bytes: 42,sha256: support}]}));
	assert.equal(dialsCratePair(packages).provider.name,runtime);
	for(const mutate of [x=>x.pop(),x=>{x[0].requires=[];},x=>{x[1].runtimeIdentity="b".repeat(64);},x=>{x[1].artifacts[0].path=x[0].artifacts[0].path;}])
{
		const bad=structuredClone(packages);mutate(bad);assert.throws(()=>dialsCratePair(bad));
}
});

test("Ruby iterator cells require both installed applications, an independent reinstall, and both clean builds",()=>{
	const read=n=>readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/"+n+".json",import.meta.url)),r=JSON.parse(read("ruby-immediate")),ledger=JSON.parse(read("ledger"));
	const expected=dialsRoutes.map(k=>"ruby/iterator/"+k+"/signature");assert.deepEqual(rubyImmediateKeys(r),expected);
	const map=new Map();assert.equal(addRubyImmediateCells(map,{},()=>assert.fail()),0);assert.equal(addRubyImmediateCells(map,ledger,read),2);assert.deepEqual([...map.keys()],expected);
	const prior=new Map([[expected[1],"old"]]);assert.throws(()=>addRubyImmediateCells(prior,ledger,read));assert.equal(prior.size,1);
	for(const mutate of [
		v=>{v.routes["reviewed-ir"].trials.pop();}
		, v=>{v.reinstalled["ordinary-source"].runs.boundary.observed.recovered=[];}

		, v=>{v.routes["reviewed-ir"].trials[1].semantic.install.runs.original.state="open";}
		, v=>{v.hosted.job=148501354596;}]){
		const wrong=structuredClone(r);mutate(wrong);assert.throws(()=>rubyImmediateKeys(wrong));
		}
});

test("Dials archive replay requires four ordered independent builds and original terminal digests",()=>{
	const lines=[];for(const r of dialsRoutes)for(const p of ["first","second"])
{
		lines.push("Starting independent Ruby Dials "+r+" "+p,"Installed independent Ruby Dials "+r+" "+p+" "+sha256(r));
}
	lines.push("Verified installed Ruby Dials groups: "+sha256("comparison"));assert.equal(rubyDialsOrder(lines).comparison,sha256("comparison"));
	for(const mutate of [l=>l.pop(),l=>l.splice(2,2),l=>l.push(l.at(-1)),l=>l.splice(5,1,l[7]),l=>{l[3]=l[3].replace(sha256(dialsRoutes[0]),sha256("different"));}])
{
		const bad=[...lines];mutate(bad);assert.throws(()=>rubyDialsOrder(bad));
}
});
test("Dials evidence distinguishes a projected Unit, normal exhaustion, close and failed pulls",()=>{
	const expected=Object.fromEntries(["gem","embeddedReceipt","runtimeIdentity","publicApi","original","boundary"].map(k=>[k,sha256(k)]));
	const {original,boundary,...pkg}=expected;
	const obs={...pkg,tool: ["ruby","3.3.12"],interpreter: sha256("ruby")
	, runs: {
		original: {client: original,observed: "",stdout: sha256(""),state: "closed"}
		, boundary: {client: boundary,observed: structuredClone(rubyCursorBoundary),stdout: sha256(JSON.stringify(rubyCursorBoundary)+"\n"),state: "closed"}}};
	checkDialsInstall(obs,expected);
	for(const mutate of [
		x=>{x.runs.boundary.observed.units=[];}
		, x=>{x.runs.boundary.observed.step=x.runs.boundary.observed.factory;}

		, x=>{x.runs.original.client=boundary;}
		, x=>{x.runs.original.state="open";}
		, x=>{x.gem=sha256("replacement");}
		, x=>{x.runs.boundary.stdout=sha256("");}]){
		const bad=structuredClone(obs);mutate(bad);assert.throws(()=>checkDialsInstall(bad,expected));
		}
});

test("Dials requires three distinct immediate protocols, a typed pull failure and filesystem close",()=>{
	const protocols=[["checked","checkedNext","EIO"],["sequence","next","BaseIO"],["units","nextUnit","IO"]];
	const ir={schemaVersion: 3,errors: [{id: "error:Step.Dials.checked"}]
	, declarations: protocols.map(([open,next,effect])=>({
		id: "lean:Dials."+open
		, resultMode: "iterator"
		, effects: []
		, failure: {errors: open==="checked"?["error:Step.Dials.checked"]:[]}
		, source: {producer: "lean",declaration: "Dials."+open
		, extensions: {"lean-bridge.dev/pull-protocol": {open: "Dials."+open,next: "Dials."+next,close: "Dials.finish"}
			, "lean-bridge.dev/pull-effect": effect
			, "lean-bridge.dev/native-effects-v1": {close: ["capability:native.filesystem"]}}}
	}))};ir.declarations.push({source: {declaration: "Dials.counts"},resultMode: "sync"});
	assert.equal(dialsSites(ir).length,3);
	for(const mutate of [
		v=>{v.errors=[];}
		, v=>{v.declarations[0].failure.errors=[];}
		, v=>{v.declarations[0].effects.push("async");}
		, v=>{v.declarations[1].source.extensions["lean-bridge.dev/pull-protocol"].next="Dials.checkedNext";}
		, v=>{v.declarations[2].source.extensions["lean-bridge.dev/pull-effect"]="BaseIO";}
		, v=>{delete v.declarations[2].source.extensions["lean-bridge.dev/native-effects-v1"];}
		, v=>{v.declarations.pop();}]){
		const bad=structuredClone(ir);mutate(bad);assert.throws(()=>dialsSites(bad));
		}
});
