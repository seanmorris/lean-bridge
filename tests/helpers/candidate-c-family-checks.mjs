/** @file Small native verifier controls, not release-candidate or Lean behavior evidence. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdir,mkdtemp,readFile,rm,symlink,writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname,join } from "node:path";
import test from "node:test";
import { canonicalJson,sha256 } from "../../src/capsule/node.mjs";
import { observeCFamilyConsumer } from "../../scripts/lib/candidate-c-family-relocation.mjs";
import { nativeCorpusSuites } from "../../scripts/lib/candidate-c-family-corpus.mjs";
import { stageObservedPackageTest } from "../../scripts/lib/candidate-handoff-observer.mjs";
import { corpusCandidate } from "../../scripts/lib/candidate-npm-corpus.mjs";
import { cFamilyOrigin,checkCFamilyComparisonLog,checkCFamilyOrigin } from "../../scripts/lib/candidate-c-family-origin.mjs";
import { cFamilyPositionFacts } from "../../scripts/lib/candidate-c-family-positions.mjs";
import { directIdentitySource } from "../../scripts/lib/candidate-callable-identity.mjs";
import { callableReviewedIr } from "./callable-fixture.mjs";
import { structuredCallableReviewedIr } from "./structured-callable-fixture.mjs";
import { compoundReviewedIr } from "./compound-source-fixture.mjs";
import { callableCConsumer } from "./callable-c-consumer.mjs";
import { structuredCallableCConsumer } from "./structured-callable-c-consumer.mjs";
import { nativeCompoundConsumer } from "./native-compound-consumers.mjs";
import { addCFamilyCells } from "../../scripts/lib/candidate-c-family-cells.mjs";
import { expectedCallableScopes } from "../../scripts/lib/candidate-callable-join.mjs";
import { directIdentityPositions } from "../../scripts/lib/candidate-callable-identity.mjs";
import { addOracleCells } from "../../scripts/lib/candidate-oracle-cells.mjs";

test("only pinned native suites add cells; authentic overlaps retain their original witness",async()=>{
	const docs=new URL("../../docs/evidence/candidate-226b7fe8/",import.meta.url);
	const ledger=JSON.parse(await readFile(new URL("ledger.json",docs))),oracle=await readFile(new URL("native-oracle-corpus.json",docs));
	const exact=new Map(); addOracleCells(exact,ledger,()=>oracle); const original=new Map(exact);
	assert.equal(addCFamilyCells(exact,{candidate: corpusCandidate},()=>assert.fail("read without pin")),0);
	const receipts={},pins={},hash=sha256("control");
	for(const [i,[suite,[target,f]]] of Object.entries(nativeCorpusSuites).entries())
	{
		const hosts=target==="native" ? ["c","cpp"] : [target],rows=["ordinary-source","reviewed-ir"].flatMap(path=>hosts.map(profile=>({
			profile
			, path
			, archive: {sha256: sha256(profile+path)}
			, caller: hash
			, model: hash
			, runtime: hash
			, receipt: hash
			, binding: hash
		})));
		const entries=(arr,fn)=>Object.fromEntries(arr.map(key=>[key,fn(key)])),ids=rows.map(row=>row.profile+"/"+row.path);
		const pass={report: hash,tap: hash,relocations: entries(ids,()=>hash)},upload=i+1,digest="sha256:"+hash;
		const r={
			schemaVersion: 1
			, scope: "installed-native-corpus-archive"
			, suite
			, candidate: corpusCandidate
			, verifier: cFamilyOrigin.verifier
			, hosted: {...cFamilyOrigin,attempt: 1,conclusion: "failure",upload,digest}
			, log: hash,test: hash,comparison: hash,originals: {first: pass,second: pass}
			, sources: entries(hosts,()=>hash)
			, rows
			, identity: f==="callables" ? entries(ids,()=>directIdentityPositions) : {}
			, scopes: entries(hosts,()=>expectedCallableScopes(false)[f].map(([shape,positions])=>({shape,positions})))
		};
		const bytes=canonicalJson(r); receipts["c-family-"+suite]=bytes; pins[suite]={sha256: sha256(bytes),upload,digest,voComment: 1};
	}
	const read=k=>receipts[k],join=(m,p)=>addCFamilyCells(m,{candidate: corpusCandidate,cFamilyCorpus: p},read);
	assert.equal(join(exact,pins),296); for(const [id,obs] of original) assert.deepEqual(exact.get(id),obs);
	assert.equal(exact.has("c/unit/reviewed-ir/callback-parameter"),false);
	assert.equal(exact.has("cpp/alias/ordinary-source/callback-result"),false);
	assert.equal(exact.get("c/closure/reviewed-ir/result").evidence,"c-family-c-callables");
	const partial=new Map(original); join(partial,{"cpp-callables": pins["cpp-callables"]});
	assert.equal(partial.has("c/closure/reviewed-ir/result"),false);
	assert.throws(()=>join(partial,{"cpp-callables": pins["c-callables"]})); const untouched=new Map(original);
	assert.throws(()=>join(untouched,{...pins,"cpp-structured-callables": {...pins["cpp-structured-callables"],upload: -1}}));
	assert.deepEqual(untouched,original);
});

test("native archive scope requires observed calls, never the ignored Unit input or a transparent alias callback",async()=>{
	for(const host of ["c","cpp"]) for(const [fixture,ir] of [["callables",callableReviewedIr()],["compounds",compoundReviewedIr()],["structured-callables",structuredCallableReviewedIr()]])
	{
		const caller=fixture==="compounds" ? await nativeCompoundConsumer(host) : host==="cpp" ? await readFile("tests/fixtures/"+(fixture==="callables" ? "callable" : "structured-callable")+"-consumers/cpp.cpp","utf8") : fixture==="callables" ? callableCConsumer() : structuredCallableCConsumer();
		const facts=cFamilyPositionFacts(fixture,ir,host,caller);
		assert.equal(facts.reduce((n,s)=>n+s.positions.length,0),{callables: 75,compounds: 10,"structured-callables": 30}[fixture]);
		const excluded=f=>f.shape==="unit" && f.positions.includes("callback-parameter") || f.shape==="alias" && f.positions.includes("callback-result");
		assert.ok(!facts.some(excluded));
		if(fixture==="callables") assert.equal(directIdentitySource(host,caller),sha256(caller));
		const remove=fixture==="compounds" ? "transform(" : host==="cpp" ? "EXERCISE(" : "static void check_";
		assert.throws(()=>cFamilyPositionFacts(fixture,ir,host,caller.replaceAll(remove,"missing(")));
	}
});

test("a sibling upload, retry or echoed hash cannot qualify a native suite",()=>{
	const suite="c-callables",sha=cFamilyOrigin.verifier,repo={full_name: "seanmorris/lean-bridge"};
	const run={id: cFamilyOrigin.run,head_sha: sha,repository: repo,head_repository: repo,path: ".github/workflows/candidate-native-delivery.yml",event: "create",head_branch: "ci/vo1224-c-family/"+sha,run_attempt: 1,status: "completed",conclusion: "success"};
	const names=["Check out the immutable PR candidate separately","Install the pinned producer toolchain","Build twice and replay with downstream tools only","Retain "+suite+" package evidence"];
	const job={id: cFamilyOrigin.job,run_id: run.id,run_attempt: 1,name: "Installed C and C++ callback and compound corpus",head_sha: sha,labels: ["ubuntu-24.04"],status: "completed",conclusion: "success",started_at: "2026-12-08T10:00:00Z",completed_at: "2026-12-08T10:30:00Z",steps: names.map(name=>({name,conclusion: "success"}))};
	const h="a".repeat(64),a={id: 1,name: "candidate-"+suite+"-"+corpusCandidate+"-"+sha,workflow_run: {id: run.id,head_sha: sha},expired: false,digest: "sha256:"+h,size_in_bytes: 1024,created_at: "2026-12-08T10:29:00Z"};
	checkCFamilyOrigin(suite,run,job,a);
	assert.throws(()=>checkCFamilyOrigin(suite,run,job,{...a,name: a.name.replace("c-callables","cpp-callables")}));
	assert.throws(()=>checkCFamilyOrigin(suite,run,{...job,run_attempt: 2},a));
	assert.throws(()=>checkCFamilyOrigin(suite,run,job,{...a,created_at: "2026-12-08T09:59:00Z"}));
	const line="2026-12-08T10:20:00.123Z "+suite+" checked: "+h;
	checkCFamilyComparisonLog(line,suite,h); assert.throws(()=>checkCFamilyComparisonLog(line+"\n"+line,suite,h));
	assert.throws(()=>checkCFamilyComparisonLog(line.replace("Z ","Z echo "),suite,h));
	assert.throws(()=>checkCFamilyComparisonLog(line,"cpp-callables",h));
});

test("the native observer stages the five exact candidate tests without rewriting their public callers",async()=>{
	const scratch=await mkdtemp(join(tmpdir(),"lb-observe-control-"));
	try
	{
		for(const [suite,[,,,name]] of Object.entries(nativeCorpusSuites))
		{
			const root=join(scratch,suite),file=suite+".test.mjs",original=execFileSync("git",["show",corpusCandidate+":tests/"+file]);
			assert.ok(original.includes('test("'+name+'"')); const staged=await stageObservedPackageTest(process.cwd(),file,root,join(root,"retained"));
			assert.deepEqual(await readFile(staged),original);
			assert.ok((await readFile(join(root,"tests/helpers/copied-fixture-install.mjs"),"utf8")).includes("const observed=await original(options);"));
		}
	}
	finally
	{ await rm(scratch,{recursive: true,force: true}); }
});

test("the runtime-only observer resolves shipped ELF libraries after moving the binary and rejects a wrong caller digest",{
	skip: process.platform!=="linux" || process.arch!=="x64"
},async()=>{
	const scratch=await mkdtemp(join(tmpdir(),"lb-native-elf-control-"));
	try
	{
		const store=async(p,bytes)=>{await mkdir(dirname(p),{recursive: true});await writeFile(p,bytes);};
		const folder=join(scratch,"records"),dir=join(folder,"ordinary-source"),handoff=join(dir,"handoff");
		const model=canonicalJson({control: true}); await store(join(dir,"model.json"),model);
		await store(join(handoff,"package-set-receipt.json"),canonicalJson({testOnly: true}));
		for(const profile of ["c","cpp"])
		{
			const consumer=join(scratch,"client"),root=join(consumer,profile),name=profile==="cpp" ? "callables-api" : "callables";
			const installed=join(root,name+"-1.0.0-"+profile),ext=profile==="c" ? "h" : "hpp";
			const files={}; const put=async(p,bytes)=>{await store(join(installed,p),bytes);files[p]={bytes: Buffer.byteLength(bytes),sha256: sha256(bytes)};};
			await put("share/lean-bridge/component/model.json",model);
			await put("include/callables."+ext,(profile==="cpp" ? 'extern "C" ' : "")+"int answer(void);\n");
			await put("lib/pkgconfig/"+name+".pc",[
				"prefix=${pcfiledir}/../.."
				, "Name: "+name
				, "Description: verifier control"
				, "Version: 1.0.0"
				, "Cflags: -I${prefix}/include"
				, "Libs: -L${prefix}/lib -Wl,-rpath,${prefix}/lib -lcallables"
				, ""
			].join("\n"));
			for(const [lib,source,args] of [
				["leanshared","int control(void){return 41;}",[]]
				, ["callables","int control(void); int answer(void){return 1+control();}",["-L"+join(installed,"lib"),"-Wl,-rpath,$ORIGIN","-lleanshared"]]
			]){
				const p="lib/lib"+lib+".so",target=join(installed,p);
				execFileSync("/usr/bin/cc",["-shared","-fPIC","-x","c","-","-o",target,...args],{input: source});
				const bytes=await readFile(target); files[p]={bytes: bytes.length,sha256: sha256(bytes)};
			}
			await store(join(installed,"lean-bridge-package.json"),canonicalJson({files,pkgConfig: name,runtimeIdentity: "runtime",bindingIrSha256: "binding"}));
			const source='#include "callables.'+ext+'"\n#include <stdio.h>\nint main(void){printf("control:%d\\n",answer());return 0;}\n';
			await store(join(root,"consumer."+profile),source); await mkdir(join(root,"tools"));
			for(const bin of ["as","ld"]) await symlink("/usr/bin/"+bin,join(root,"tools",bin));
			const pkg={target: profile,name,version: "1.0.0",artifacts: [{sha256: "archive"}],runtimeIdentity: "runtime"};
			const options={profile,consumer,handoff,packages: [pkg],fixture: {success: "control"}};
			const observed={command: join(root,"consumer"),consumerSha256: sha256(source),checks: 42};
			await assert.rejects(observeCFamilyConsumer(options,{...observed,consumerSha256: "wrong"},folder),assert.AssertionError);
			await observeCFamilyConsumer(options,observed,folder);
			const trace=JSON.parse(await readFile(join(dir,profile+"-relocation.json")));
			assert.deepEqual(trace.runs,[false,true].map(relocated=>({relocated,stdout: "control:42\n",libraries: ["libcallables.so","libleanshared.so"]})));
		}
	}
	finally
	{ await rm(scratch,{recursive: true,force: true}); }
});
