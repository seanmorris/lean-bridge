/** @file Controls for closed specializations, erased binders and genuine Lean instance selection. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {createRequire} from "node:module";
import {cp,mkdir,mkdtemp,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import test from "node:test";
import {generateJavaScriptPackage} from "../../src/backends/javascript/generate.mjs";
import {checkManagedSignatureResults} from "../../scripts/lib/candidate-managed-specialization-clients.mjs";
import {checkManagedSignatureTrace} from "../../scripts/lib/candidate-managed-specialization-replay.mjs";
import {addManagedSignatureCells} from "../../scripts/lib/candidate-managed-signature-cells.mjs";
import {specializationSelection,specializedContract,checkSpecializedBrowserResult} from "../../scripts/lib/candidate-specialization.mjs";
import {nativeSpecializationProbes} from "../../scripts/lib/candidate-native-specialization-probes.mjs";
import {checkInstalledRustSpecializations} from "../../scripts/lib/candidate-specialization-portable.mjs";
import {checkRustAliasRefusals,rustAliasProbe} from "../../scripts/lib/candidate-portable-alias-controls.mjs";
import {checkNativeSignatureTrace} from "../../scripts/lib/candidate-native-specialization-replay.mjs";
import {readFileSync} from "node:fs";
import {addNativeSignatureCells} from "../../scripts/lib/candidate-native-signature-cells.mjs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";

test("managed specializations require original and relocated outputs, correct instance choice, closed names and a wide Nat",()=>{
	const wide=(1n<<130n)+7n;
	for(const [profile,n,checks] of [["java",11,2070],["kotlin",11,2036],["dotnet",15,2030]])
	{
		const original="specialization-ok:"+checks+"\n",bounds=n+",4,37,0,0\n"+[n,4,37,wide,2n*wide].join(",")+"\n";
		const record=s=>[[original,original],[s,s]];assert.equal(checkManagedSignatureResults(profile,record(bounds)),checks);
		for(const other of [bounds.replaceAll(",37,",",42,"),bounds.replaceAll(",4,",",3,"),bounds.split("\n")[0]+"\n",bounds.replace(String(2n*wide),"14")])assert.throws(()=>checkManagedSignatureResults(profile,record(other)));
		assert.throws(()=>checkManagedSignatureResults(profile,[[original,original],[bounds,""]]));assert.throws(()=>checkManagedSignatureResults(profile,[["specialization-ok:1\n","specialization-ok:1\n"],[bounds,bounds]]));
	}
});
test("NuGet specialization evidence cannot substitute another restore, deployment, caller or package",()=>{
	const pkg={archive: sha256("package"),manifest: sha256("manifest"),fileSet: sha256("file set")},src=sha256("original"),boundary=sha256("boundary");
	const sources={"tests/fixtures/specialization-consumers/dotnet.cs": src,"scripts/fixtures/candidate-specializations/managed.cs": boundary};
	const wide=(1n<<130n)+7n,out="specialization-ok:2030\n",checks="15,4,37,0,0\n"+[15,4,37,wide,2n*wide].join(",")+"\n";
	const closure={packageFileSetSha256: pkg.fileSet,receiptSha256: pkg.manifest,interpreterSha256: sha256("host"),cacheFilesSha256: sha256("cache"),buildInputsSha256: sha256("inputs")};
	const t={archive: pkg.archive,checks: 2030,observations: [["original",src,out],["boundary",boundary,checks]].map(([id,source,stdout])=>({id,source,original: stdout,relocated: stdout,closure: {...closure,deployedFilesSha256: sha256(id)}}))};
	checkManagedSignatureTrace("dotnet",t,pkg,sources);
	for(const change of [x=>{x.archive=sha256("uninstalled");},x=>{x.observations[1].source=src;},x=>{x.observations[1].closure={...x.observations[0].closure};},x=>{x.observations[1].closure.receiptSha256=sha256("other");},x=>{delete x.observations[0].closure.buildInputsSha256;},x=>{delete x.observations[0].relocated;}])
	{const changed=structuredClone(t);change(changed);assert.throws(()=>checkManagedSignatureTrace("dotnet",changed,pkg,sources));}
});
test("accept eighteen signatures from both genuine managed installations but never a substituted package or borrowed host",()=>{
	const read=n=>readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/"+n+".json",import.meta.url)),ledger=JSON.parse(read("ledger")),name="managed-specializations",m=new Map();
	assert.equal(addManagedSignatureCells(m,ledger,read),18);assert.ok([...m.keys()].every(k=>/^(java|kotlin|dotnet)\/(generic|implicit|instance)\/(ordinary-source|reviewed-ir)\/signature$/u.test(k)));assert.throws(()=>addManagedSignatureCells(m,ledger,read));
	for(const change of [r=>{r.routes[0].rows.kotlin=r.routes[0].rows.java;},r=>{delete r.routes[1].rows.dotnet;},r=>{r.routes[0].packages.maven.archive=r.routes[1].packages.maven.archive;},r=>{r.routes[0].rows.java.resolution.pom=r.routes[0].packages.maven.manifest;},r=>{r.routes[0].rows.dotnet.observations[1].relocated="";},r=>{r.routes[1].contract.applications.chooseWord="unselected";}])
	{
		const r=JSON.parse(read(name));change(r);const raw=canonicalJson(r),pin={...ledger.managedSpecializations,sha256: sha256(raw)},out=new Map();assert.throws(()=>addManagedSignatureCells(out,{...ledger,managedSpecializations: pin},n=>n===name?raw:read(n)));assert.equal(out.size,0);
	}
});

test("Rust alias controls reject a bare payload only at the designated installed argument or result",{
	skip: !process.env.LEAN_BRIDGE_CARGO || !process.env.LEAN_BRIDGE_RUSTC
},async t=>{
	const app=await mkdtemp(join(tmpdir(),"alias-probe-control-"));t.after(()=>rm(app,{recursive: true}));
	await mkdir(join(app,"src/bin"),{recursive: true});const tools=process.env;
	await writeFile(join(app,"Cargo.toml"),'[package]\nname="structured-api"\nversion="1.0.0"\nedition="2021"\n');
	const lib=join(app,"src/lib.rs"),base="#[derive(Clone)] pub struct Payload; pub struct Held; pub fn make_nested_alias(_: &Payload)->Result<Held,()>{Ok(Held)} ";
	const call="pub fn call_nested_alias(_: &Payload,_:impl FnMut(Vec<Option<Payload>>)->Result<Vec<Option<Payload>>,()>)->Result<String,()>{Ok(String::new())}";
	const held="impl Held{pub fn call(&self,_:&[Option<Payload>]){}}";await writeFile(lib,base+held+call);
	const env={PATH: "/usr/bin:/bin",RUSTC: tools.LEAN_BRIDGE_RUSTC,CARGO_HOME: join(app,"cargo-home")};execFileSync(tools.LEAN_BRIDGE_CARGO,["generate-lockfile","--offline"],{cwd: app,env});
	const result=await checkRustAliasRefusals(app,tools,env);
	for(const site of ["argument","result"])assert.deepEqual(result[site],{code: 101,source: sha256(rustAliasProbe(site)),diagnostic: "E0308"});assert.deepEqual(result.control,result.recovery);
	await writeFile(lib,base+held);await assert.rejects(checkRustAliasRefusals(app,tools,env));
	await writeFile(lib,base+"impl Held{pub fn call<T>(&self,_:&[T]){}}"+call);await assert.rejects(checkRustAliasRefusals(app,tools,env));
});

test("native signature credit requires both real placed packages, the original callers and restored compiler controls",()=>{
	const name="native-specializations",read=n=>readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/"+n+".json",import.meta.url));
	const l=JSON.parse(read("ledger")),m=new Map();assert.equal(addNativeSignatureCells(m,l,read),12);
	assert.throws(()=>addNativeSignatureCells(m,l,read));assert.equal(m.size,12);
	for(const mutate of [
		r=>{r.routes[0].rows[1].checks=2016;}
		, r=>{r.routes[1].rows[0].probes.recovery=false;}
		, r=>{delete r.routes[1].rows[1].probes.refused.choose;}
		, r=>{r.routes[1].rows[0].source=r.routes[0].rows[1].source;}
		, r=>{r.routes[0].archives.pop();}
		, r=>{r.routes[0].comparison=r.routes[1].comparison;}
	]){
		const r=JSON.parse(read(name));mutate(r);const b=canonicalJson(r),out=new Map(),pin={...l.nativeSpecializations,sha256: sha256(b)};
		assert.throws(()=>addNativeSignatureCells(out,{...l,nativeSpecializations: pin},()=>b));assert.equal(out.size,0);
	}
});

test("native relocation checks both loaded libraries and the host-specific installed assertion count",()=>{
	const historical=JSON.parse(execFileSync("git",["show","226b7fe8:docs/evidence/native-specialization-closure-20261010/c-family.json"]));
	for(const {profile,checks,consumerSha256,packages,bindingIrSha256} of historical.reports)
	{
		const expected={archive: packages[0].artifacts[0].sha256,source: consumerSha256,runtime: packages[0].runtimeIdentity,binding: bindingIrSha256,manifest: "a".repeat(64),fileSet: "b".repeat(64),header: "c".repeat(64)};
		// Only an envelope for rejection tests: this is not a replay of a hosted executable.
		const runs=[false,true].map(relocated=>({relocated,stdout: "specialization-ok:"+checks+"\n",libraries: ["libleanshared.so","libspecialized_gmp.so"]}));
		const input={...expected,profile,runpath: "$ORIGIN/lib",compilerFreeExecution: true,runs,compiler: {version: "13.3.0",sha256: "d".repeat(64)},executable: "e".repeat(64)};
		checkNativeSignatureTrace(profile,input,expected);
		for(const edit of [x=>{x.runs[1].relocated=false;},x=>{x.runs[1].stdout="specialization-ok:100\n";},x=>{x.runs[0].libraries=["libspecialized.so"];},x=>{x.runs[1].libraries=[];},x=>{x.archive=x.binding;},x=>{x.compilerFreeExecution=false;}])
		{const bad=structuredClone(input);edit(bad);assert.throws(()=>checkNativeSignatureTrace(profile,bad,expected));}
	}
});

test("native header controls distinguish an open generic from a missing or broken header",async t=>{
	const root=await mkdtemp(join(tmpdir(),"lb-native-header-control-"));t.after(()=>rm(root,{recursive: true}));
	const closed=["echo_word","choose_word","first_text_word","double_word"];
	for(const host of ["c","cpp"])
	{
		const cpp=host==="cpp",header=join(root,cpp?"specialized.hpp":"specialized.h");
		const stub=names=>(cpp?"namespace lean_bridge::specialized {":"")+names.map(n=>"void "+(cpp?"":"specialized_")+n+"(void);").join("\n")+(cpp?"}":"");
		await writeFile(header,stub(closed));const facts=await nativeSpecializationProbes(host,root);
		assert.equal(facts.recovery,true);assert.deepEqual(Object.keys(facts.refused),["echo","choose","first","duplicate"]);
		await writeFile(header,stub([...closed,"choose"]));await assert.rejects(nativeSpecializationProbes(host,root));
		await writeFile(header,stub(closed.slice(1)));await assert.rejects(nativeSpecializationProbes(host,root));
	}
});

test("the installed Rust probe distinguishes an exported generic from a missing concrete API",{
	skip: !process.env.LEAN_BRIDGE_CARGO || !process.env.LEAN_BRIDGE_RUSTC
},async t=>{
	const root=await mkdtemp(join(tmpdir(),"lb-specialization-rust-control-"));t.after(()=>rm(root,{recursive: true}));
	await mkdir(join(root,"src/bin"),{recursive: true});await writeFile(join(root,"Cargo.toml"),'[package]\nname="specialized"\nversion="1.0.0"\nedition="2021"\n');
	const lib=join(root,"src/lib.rs"),stub=xs=>xs.map(x=>"pub fn "+x+"() {}").join("\n"),closed=["echo_word","choose_word","first_text_word","double_word"];
	await writeFile(lib,stub(closed));const tools=process.env;
	execFileSync(tools.LEAN_BRIDGE_CARGO,["generate-lockfile","--offline"],{cwd: root,env: {PATH: "/usr/bin:/bin",RUSTC: tools.LEAN_BRIDGE_RUSTC,CARGO_HOME: join(root,"cargo-home")}});
	const verify=()=>checkInstalledRustSpecializations(root,tools,{}),facts=await verify();
	assert.deepEqual(Object.keys(facts.refused),["echo","choose","first","duplicate"]);assert.equal(facts.recovery,true);
	await writeFile(lib,stub([...closed,"choose"]));await assert.rejects(verify());
	await writeFile(lib,stub(closed.slice(1)));await assert.rejects(verify());
});

test("the generated closed declarations compile the strict downstream client and expose no open implementation",async t=>{
	const root=await mkdtemp(join(tmpdir(),"lb-specialization-types-"));t.after(()=>rm(root,{recursive: true}));
	const dest=join(root,"node_modules/specialized");await mkdir(dest,{recursive: true});
	const {expected}=specializationSelection("reviewed-ir"),dts=generateJavaScriptPackage(expected)["index.d.ts"];
	assert.equal(Object.keys(specializedContract(expected,dts).applications).length,10);
	await writeFile(join(dest,"package.json"),JSON.stringify({name: "specialized",type: "module",types: "./index.d.ts"}));await writeFile(join(dest,"index.d.ts"),dts);
	await cp(new URL("../fixtures/candidate-npm-consumers/specialized.ts",import.meta.url),join(root,"client.mts"));
	await writeFile(join(root,"tsconfig.json"),JSON.stringify({files: ["client.mts"],compilerOptions: {strict: true,noEmit: true,skipLibCheck: false,module: "NodeNext",target: "ES2022",types: [],lib: ["ES2022","DOM","ESNext.Disposable"]}}));
	execFileSync(process.execPath,[createRequire(import.meta.url).resolve("typescript/lib/tsc"),"-p","tsconfig.json"],{cwd: root,timeout: 60000});
	assert.throws(()=>specializedContract(expected,dts+"\nexport declare function echo(t: unknown): unknown;"));
	const ir=structuredClone(expected),fn=ir.declarations.find(d=>d.name==="chooseWord");
	fn.source.extensions["lean-lang.org/specialization"].application="(@_root_.Specialized.choose.{0} UInt32 default)";
	assert.throws(()=>specializedContract(ir,dts));
});

test("ordinary and reviewed configurations select the same closed contract through different inputs",()=>{
	const ordinary=specializationSelection("ordinary-source"),reviewed=specializationSelection("reviewed-ir");
	assert.equal(ordinary.configuration.specializations.length,10);assert.equal(ordinary.reviewed,false);
	assert.deepEqual(reviewed.configuration,{schemaVersion: 1,modules: ["Specialized"]});assert.equal(reviewed.reviewed,true);
	assert.deepEqual(ordinary.expected,reviewed.expected);assert.throws(()=>specializationSelection("unknown"));
});

test("a historical browser observation needs the actual route, realm and non-default instance",()=>{
	const path="docs/evidence/signature-specializations-hosted-20261028/hosted/output/browser/browser.json";
	const report=JSON.parse(execFileSync("git",["show","226b7fe8:"+path],{maxBuffer: 4<<20}));
	for(const row of report.routes) for(const {profile,browser} of row.browsers.observations) for(const e of browser.browser.executions)
	{
		checkSpecializedBrowserResult(e.observation,profile,row.route);
		const wrong=structuredClone(e.observation);wrong.results.instanceDefault=0;assert.throws(()=>checkSpecializedBrowserResult(wrong,profile,row.route));
		assert.throws(()=>checkSpecializedBrowserResult(e.observation,profile,row.route==="ordinary"?"reviewed":"ordinary"));
	}
});
