/** @file Candidate evidence is scoped to actual archives, source routes, positions and profiles. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import test from "node:test";
import { candidateGapRows,checkedCandidateSlices,nominalCandidateSlices } from "../../scripts/lib/candidate-release-gaps.mjs";
import { canonicalJson,sha256 } from "../../src/capsule/node.mjs";
import {addPortableSignatureCells} from "../../scripts/lib/candidate-portable-signature-cells.mjs";
import {addDirectSubtypeCells,directSubtypeKeys} from "../../scripts/lib/candidate-direct-subtype-receipts.mjs";
import {addEnvelopeCells,envelopeReceiptKeys} from "../../scripts/lib/candidate-envelope-receipts.mjs";
import {addPerlPacketCells,perlPacketReceiptKeys} from "../../scripts/lib/candidate-perl-packet-receipt.mjs";
import {addStationCells,stationReceiptKeys} from "../../scripts/lib/candidate-station-receipt.mjs";
import {addRustPairCells,rustPairReceiptKeys} from "../../scripts/lib/candidate-rust-pair-receipt.mjs";
import {addPerlEnvelopeCells,verifyPerlEnvelopeReceipt} from "../../scripts/lib/candidate-perl-envelope-receipt.mjs";
import {addPerlPairFieldCells,perlPairFieldKeys} from "../../scripts/lib/candidate-perl-pair-cells.mjs";
import {addPerlCursorCells,perlCursorKeys} from "../../scripts/lib/candidate-perl-immediate-cells.mjs";
import {addZendCallbackCells,verifyZendCallbackSuite} from "../../scripts/lib/candidate-zend-callback-cells.mjs";
import "./candidate-zend-tile-field-checks.mjs";
import "./candidate-matrix-preflight-checks.mjs";
import "./candidate-watch-verdict-checks.mjs";
import "./candidate-zend-pulls-checks.mjs";
import {rustPairAuthority} from "../../scripts/lib/candidate-rust-pair-verification.mjs";
import { nominalPrimitiveSubtypeNativeCounts } from "./nominal-primitive-subtype-native-fixture.mjs";
import { loggedJvmCandidateReport } from "../../scripts/lib/nominal-jvm-candidate.mjs";
import { addOracleCells } from "../../scripts/lib/candidate-oracle-cells.mjs";
import { addNugetCells } from "../../scripts/lib/candidate-nuget-positions.mjs";
import { candidateProofJob,checkProofRouteTap,proofControlTap } from "../../scripts/lib/candidate-proof-jobs.mjs";
import { directProofErasureHostedLanes } from "./direct-proof-erasure-hosted-archive.mjs";
import { checkRustVendor } from "../../scripts/lib/candidate-rust-corpus.mjs";
import { addRustCells,rustPositionFacts } from "../../scripts/lib/candidate-rust-positions.mjs";
import { addDirectProofCells } from "../../scripts/lib/candidate-proof-cells.mjs";
import {candidateProofRefusals,proofAuditPath} from "../../scripts/lib/candidate-proof-refusals.mjs";
import { requireProofPerlVariants } from "../../scripts/lib/candidate-perl-proof.mjs";
import { addPerlProofCells } from "../../scripts/lib/candidate-perl-proof-cells.mjs";
import { checkProofPythonFloors } from "../../scripts/lib/candidate-proof-python.mjs";
import { candidateApiArgs } from "../../scripts/lib/candidate-gh-api.mjs";
import { rubyCallerFacts } from "../../scripts/lib/candidate-ruby-corpus.mjs";
import { pythonCallerFacts } from "../../scripts/lib/candidate-python-corpus.mjs";
import { addPythonCorpusCells,assertPythonCorpusRoute } from "../../scripts/lib/candidate-python-cells.mjs";
import { addCallableIdentityCells,directIdentityContract } from "../../scripts/lib/candidate-callable-identity.mjs";
import { addPythonIdentityCells } from "../../scripts/lib/candidate-python-identity.mjs";
import { checkCorpusProducer } from "../../scripts/lib/candidate-corpus-upload.mjs";
import { checkProofArchiveCells } from "../../scripts/lib/candidate-proof-archive-cells.mjs";
import { rubyPositionFacts } from "../../scripts/lib/candidate-ruby-positions.mjs";
import { pythonPositionFacts } from "../../scripts/lib/candidate-python-positions.mjs";
import { addRubyCells,mergeRubyPositions } from "../../scripts/lib/candidate-ruby-cells.mjs";
import { callableReviewedIr } from "./callable-fixture.mjs";
import { rustCallableSignatures } from "./rust-callable-fixture.mjs";
import { structuredCallableReviewedIr } from "./structured-callable-fixture.mjs";
import { compoundReviewedIr } from "./compound-source-fixture.mjs";

const dir = new URL("../../docs/evidence/candidate-95fcc027/",import.meta.url);
const read = name=>readFileSync(new URL(name+".json",dir));
const ledger = JSON.parse(read("ledger"));

test("Python corpus requires independent relocated callers on both floors, including the 3.12 fork diagnostic",()=>{
	const hash=c=>c.repeat(64), inner=hash("a");
	const row={profile: "python",sourceRemovedBeforeInstallation: true,offlineInstall: true,compilerFreePath: true,checks: 210,consumerSha256: hash("b")};
	const floor=(version,i)=>{
		const runs=[false,true].map(relocated=>({relocated,stdout: "callable-python-ok:"+(row.checks+i*2)+"\n"}));
		return {version,baseline: hash("c"),environment: hash("d"),interpreter: hash(String(i)),inner,runs};
	};
	const extra={caller: row.consumerSha256,floors: [floor("3.11.18",0),floor("3.12.16",1)]};
	const facts=pythonCallerFacts("callables",row,extra,inner);
	const archive={sha256: hash("e"),path: "archives/callables_api-1.0.0-py3-none-manylinux_2_38_x86_64.whl"};
	const tools=extra.floors.map(f=>({version: f.version,sha256: f.interpreter}));
	assertPythonCorpusRoute({archive,inner,facts},"callables",tools);
	assert.throws(()=>assertPythonCorpusRoute({archive,inner: hash("d"),facts},"callables",tools));
	assert.throws(()=>assertPythonCorpusRoute({archive,inner,facts},"callables",[tools[1],tools[0]]));
	for(const alter of [
		e=>e.floors.pop(),e=>{ e.floors[1].interpreter=e.floors[0].interpreter; }
		, e=>{ e.floors[0].runs.pop(); },e=>{ e.floors[1].runs=e.floors[0].runs; }
		, e=>{ e.floors[1].inner=hash("e"); },e=>{ e.caller=hash("f"); }
	]){
		const copy=structuredClone(extra); alter(copy); assert.throws(()=>pythonCallerFacts("callables",row,copy,inner));
	}
});

const current=new URL("../candidate-226b7fe8/",dir);
const receiptBytes=name=>readFileSync(new URL(name+".json",current));

test("WIT proof replay requires both a relocated unary call and the public rejection of three arguments",()=>{
	const hash="a".repeat(64),candidate="b".repeat(40),route="ordinary",files={"archives/directprooferasure-1.0.0-wit-wasi.tar.gz": hash};
	const closure={receiptSha256: hash,packageFileSetSha256: hash};
	const o={profile: "wit-wasi",checks: 1005,proofSlots: 0,runtimeParameters: 1,compilerFreePath: true,offlineInstall: true,consumerSha256: hash,headerSha256: hash,witSha256: hash,closure};
	o.executions=[false,true].map(relocated=>({checks: 1005,relocated}));
	o.negativeProofArgument={rejected: true,relocated: true,suppliedArguments: 3,diagnostic: "Unknown export, invalid WIT input or 16 MiB conversion limit"};
	const surfaces={...closure,archive: hash,header: hash,wit: hash,component: hash,runtime: hash};
	const row={route,receipt: hash,surface: {files,surfaces,observation: [o],receipt: hash},build: {archives: files,packageSetReceiptSha256: hash}};
	row.verified={route,producerCommit: candidate,profile: "wit-wasi",checks: 1005,executions: 2,rejectedProofArguments: 1};
	checkProofArchiveCells("wit",row,candidate);
	for(const change of [x=>{x.witSha256="b".repeat(64);},x=>{x.negativeProofArgument.suppliedArguments=1;},x=>{x.executions.pop();}])
	{
		const copy=structuredClone(row); change(copy.surface.observation[0]); assert.throws(()=>checkProofArchiveCells("wit",copy,candidate));
	}
});

test("Python acceptance preserves the original oracle and refuses a missing floor, fault run or relocation",()=>{
	const ledger=JSON.parse(receiptBytes("ledger")),base=new Map(); addOracleCells(base,ledger,receiptBytes);
	const good=new Map(base); assert.deepEqual(addPythonCorpusCells(good,ledger,receiptBytes),{previous: 74,added: 146});
	for(const [id,v] of base) assert.deepEqual(good.get(id),v);
	for(const change of [
		r=>{r.python.pop();}
		, r=>{r.results.callables[0].facts.floors[1].runs.pop();}
		, r=>{r.results["structured-callables"][1].facts.floors[1].faults.faults=0;}
		, r=>{delete r.relocations["compounds/second/reviewed-ir"];}
	]){
		const receipt=JSON.parse(receiptBytes("pypi-corpus")); change(receipt); const bytes=Buffer.from(JSON.stringify(receipt));
		const pin={...ledger.pythonCorpus,sha256: sha256(bytes)};
		assert.throws(()=>addPythonCorpusCells(new Map(base),{...ledger,pythonCorpus: pin},()=>bytes));
	}
});

test("direct callable identity requires a call-scoped borrow and a distinct explicit return lease",()=>{
	const ir=callableReviewedIr(),actual=directIdentityContract(ir);
	assert.deepEqual([actual.callback.position,actual.closure.position],["parameter","result"]);
	assert.notEqual(actual.callback.type,actual.closure.type);
	const make=ir.declarations.find(d=>d.id===actual.closure.export);
	make.result.lifetime.scope="call"; assert.throws(()=>directIdentityContract(ir));
});

test("direct identity cannot count different positions, forged installed tools or a sibling route",()=>{
	const l=JSON.parse(receiptBytes("ledger")),key="direct-callable-identity",map=new Map();
	addCallableIdentityCells(map,l,receiptBytes); assert.equal(map.size,40);
	assert.ok(map.has("browser-worker/closure/reviewed-ir/result")); assert.ok(!map.has("java/closure/reviewed-ir/parameter"));
	for(const mutate of [
		r=>{r.bases["npm-direct-corpus"].routes[1].ts.result.expired=false;}
		, r=>{r.bases["jvm-partial-corpus"].routes[0].callers.kotlin=r.bases["jvm-partial-corpus"].routes[0].callers.java;}
		, r=>{r.bases["cargo-corpus"].routes[1].contract.closure.position="field";}
		, r=>{r.bases["rubygems-corpus"].routes[0].archives=r.bases["rubygems-corpus"].routes[1].archives;}
	]){
		const receipt=JSON.parse(receiptBytes(key)); mutate(receipt); const bytes=Buffer.from(JSON.stringify(receipt)),empty=new Map();
		assert.throws(()=>addCallableIdentityCells(empty,{...l,callableIdentity: {...l.callableIdentity,sha256: sha256(bytes)}},k=>k===key ? bytes : receiptBytes(k)));
		assert.equal(empty.size,0);
	}
});

test("an original candidate dispatch cannot stand in for a scoped verifier tag, or vice versa",()=>{
	const ledger=JSON.parse(receiptBytes("ledger")),sha=ledger.candidate,lane="nested-checked-record-browser";
	const run={event: "workflow_dispatch",head_sha: sha,path: ".github/workflows/"+lane+".yml",head_branch: "codex/vo1224-engine-inputs"};
	assert.equal(checkCorpusProducer(lane,sha,run).artifactPrefix,lane);
	for(const wrong of [{event: "create"},{head_branch: "master"},{head_sha: ledger.pythonCorpus.verifier},{path: ".github/workflows/consumer-matrix.yml"}])
		assert.throws(()=>checkCorpusProducer(lane,sha,{...run,...wrong}));
	assert.throws(()=>checkCorpusProducer(lane,ledger.pythonCorpus.verifier,{...run,head_sha: ledger.pythonCorpus.verifier}));
	const v=ledger.pythonCorpus.verifier,prior={event: "create",head_sha: v,path: ".github/workflows/candidate-native-delivery.yml",head_branch: "ci/vo1224-python-corpus/"+v};
	assert.equal(checkCorpusProducer("python-corpus",v,prior).original,false);
	assert.throws(()=>checkCorpusProducer("python-corpus",v,{...prior,event: "workflow_dispatch"}));
	const sparse={...prior,path: ".github/workflows/candidate-npm-corpus.yml",head_branch: "ci/vo1224-npm-nested-records/"+v};
	assert.equal(checkCorpusProducer("npm-nested-records",v,sparse).artifactPrefix,"candidate-npm-nested-records-"+sha);
	assert.throws(()=>checkCorpusProducer("npm-nested-records",v,{...sparse,head_branch: "ci/vo1224-npm-fields/"+v}));
	assert.throws(()=>checkCorpusProducer("npm-nested-records",sha,run));
});

test("Python identity rejects a sibling wheel, missing build, or cross-route caller trace without partial credit",()=>{
	const ledger=JSON.parse(receiptBytes("ledger")),name="direct-callable-identity-python";
	const good=new Map(); addPythonIdentityCells(good,ledger,receiptBytes); assert.equal(good.size,4);
	assert.ok(good.has("python/callback/ordinary-source/parameter") && good.has("python/closure/reviewed-ir/result"));
	for(const change of [
		r=>{r.routes[0].archive=r.routes[1].archive;}
		, r=>{r.routes[1].passes.pop();}
		, r=>{r.routes[1].passes[1].trace=r.routes[0].passes[1].trace;}
		, r=>{r.routes[0].passes[1].contract.closure.position="parameter";}
	]){
		const receipt=JSON.parse(receiptBytes(name)); change(receipt);
		const bytes=Buffer.from(JSON.stringify(receipt)),empty=new Map();
		assert.throws(()=>addPythonIdentityCells(empty,{...ledger,pythonIdentity: {...ledger.pythonIdentity,sha256: sha256(bytes)}},k=>k===name ? bytes : receiptBytes(k)));
		assert.equal(empty.size,0);
	}
});

test("accepted Ruby upload adds only new positions and rejects a repinned incomplete replay",()=>{
	const l=JSON.parse(receiptBytes("ledger")),map=new Map(); addOracleCells(map,l,receiptBytes);
	const old=new Map(map); assert.deepEqual(addRubyCells(map,l,receiptBytes),{previous: 74,added: 146});
	for(const [id,cell] of old) assert.deepEqual(map.get(id),cell);
	for(const change of [
		r=>{r.results.callables[1].facts.relocation.runs.pop();}
		, r=>{r.ruby.interpreter.sha256="1".repeat(64);}
		, r=>{r.results["structured-callables"][0].facts.documentation.executed=false;}
	]){
		const receipt=JSON.parse(receiptBytes("rubygems-corpus")); change(receipt);
		const bytes=Buffer.from(JSON.stringify(receipt)),pin={...l.rubyCorpus,sha256: sha256(bytes)};
		assert.throws(()=>addRubyCells(new Map(old),{...l,rubyCorpus: pin},()=>bytes));
	}
});

test("a fresh proof compiler pass cannot qualify host cells without both installed routes and executed TypeScript",()=>{
	const l=JSON.parse(receiptBytes("ledger")), map=new Map(), [pin]=l.directProof;
	addDirectProofCells(map,{...l,directProof: [pin]},receiptBytes); assert.equal(map.size,20);
	assert.ok([...map.keys()].every(k=>k.endsWith("/signature") || k.endsWith("/parameter")));
	for(const change of [
		r=>{delete r.routes[0].typescript;},r=>{r.routes.pop();}
		, r=>{r.routes[1].build.erasedProofs=0;}
		, r=>{r.profiles.push("python");},r=>{r.hosted.attempt++;}
	]){
		const r=JSON.parse(receiptBytes("direct-proof-npm")); change(r); const bytes=Buffer.from(JSON.stringify(r));
		assert.throws(()=>addDirectProofCells(new Map(),{...l,directProof: [{...pin,sha256: sha256(bytes)}]},k=>k==="direct-proof-npm" ? bytes : receiptBytes(k)));
	}
});

test("native proof positions require both archives, relocated executions and negative callers",()=>{
	const l=JSON.parse(receiptBytes("ledger")), pin=l.directProof.find(p=>p.key==="native");
	const check=(r,map)=>{const bytes=Buffer.from(JSON.stringify(r));
		addDirectProofCells(map,{...l,directProof: [{...pin,sha256: sha256(bytes)}]},k=>k==="direct-proof-native" ? bytes : receiptBytes(k));
	};
	const map=new Map(); check(JSON.parse(receiptBytes("direct-proof-native")),map); assert.equal(map.size,8);
	for(const mutate of [r=>{r.routes[0].verified.executions--;},r=>{r.routes[1].verified.rejectedProofArguments=0;},r=>{r.routes[1].build.archives={};}])
	{
		const r=JSON.parse(receiptBytes("direct-proof-native")); mutate(r); assert.throws(()=>check(r,new Map()));
	}
});

test("installed Ruby and Rust proof callers require relocation, tool identity and an actual arity rejection",()=>{
	const ledger=JSON.parse(receiptBytes("ledger"));
	for(const key of ["language-ruby","language-rust"])
	{
		const name="direct-proof-"+key, pin=ledger.directProof.find(p=>p.key===key);
		const join=(map,r)=>{const bytes=Buffer.from(JSON.stringify(r));
			addDirectProofCells(map,{...ledger,directProof: [{...pin,sha256: sha256(bytes)}]},k=>k===name ? bytes : receiptBytes(k));
		};
		const map=new Map(); join(map,JSON.parse(receiptBytes(name))); assert.equal(map.size,4);
		for(const change of [r=>{r.negative.diagnostic="";},r=>{r.executions.pop();},r=>{r.version="unknown";},r=>{r.closure={};},r=>{r.caller="";}])
		{
			const r=JSON.parse(receiptBytes(name)); change(r.routes[1].language); assert.throws(()=>join(new Map(),r));
		}
	}
});

test("JVM, WIT and PHP proof positions require their shipped signatures, installed calls and exact mode coverage",()=>{
	const ledger=JSON.parse(receiptBytes("ledger"));
	for(const [key,count,change] of [
		["managed-jvm",8,s=>{s.surfaces.descriptor="(JJ)J";}]
		, ["wit",4,s=>{s.observation[0].closure.packageFileSetSha256=s.surfaces.component;}]
		, ["php",8,s=>{s.observation[1].executions[0].realm="chromium";}]
	]){
		const name="direct-proof-"+key,pin=ledger.directProof.find(p=>p.key===key);
		const collect=r=>{const raw=Buffer.from(JSON.stringify(r)),cells=new Map();
			addDirectProofCells(cells,{...ledger,directProof: [{...pin,sha256: sha256(raw)}]},k=>k===name ? raw : receiptBytes(k));
			return cells;
		};
		const r=JSON.parse(receiptBytes(name)); assert.equal(collect(r).size,count);
		for(const route of [0,1])
		{
			const edited=structuredClone(r); change(edited.routes[route].surface); assert.throws(()=>collect(edited));
		}
		r.supplement.hosted.artifact.id++; assert.throws(()=>collect(r));
	}
});

test("C# proof positions require the installed NuGet package, unary signature and compiler rejection",()=>{
	const l=JSON.parse(receiptBytes("ledger")), name="direct-proof-managed-dotnet", pin=l.directProof.find(p=>p.key==="managed-dotnet");
	const check=(r,map)=>{const raw=Buffer.from(JSON.stringify(r));
		addDirectProofCells(map,{...l,directProof: [{...pin,sha256: sha256(raw)}]},k=>k===name ? raw : receiptBytes(k));
	};
	const map=new Map(); check(JSON.parse(receiptBytes(name)),map); assert.equal(map.size,4);
	for(const change of [
		r=>{r.innerReceipt=r.assembly;},r=>{r.parameter="proof";}
		, r=>{r.observation.negativeProofArgument.diagnostic="CS0000";}
		, r=>{r.observation.executions.pop();},r=>{r.sdk="latest";}
		, r=>{r.archiveSha256=r.assembly;},r=>{r.memberSet=r.innerReceipt;}
	]){
		const r=JSON.parse(receiptBytes(name)); change(r.routes[1].dotnet); assert.throws(()=>check(r,new Map()));
	}
});

test("Python corpus position claims require actual callback, owned result and packet-field comparisons",()=>{
	const source=(suite,name="python.py")=>readFileSync(new URL("../fixtures/"+suite+"-consumers/"+name,import.meta.url),"utf8");
	const primitive=source("callable"),structured=source("structured-callable"),compound=source("compound");
	const values=source("structured-callable","python-values.py"),p=callableReviewedIr(),s=structuredCallableReviewedIr(),c=compoundReviewedIr();
	assert.deepEqual(pythonPositionFacts("callables",p,primitive).find(f=>f.shape==="unit").positions,["parameter","result","callback-parameter","callback-result"]);
	assert.throws(()=>pythonPositionFacts("callables",p,primitive.replace("same(item, expected)","pass")));
	assert.deepEqual(pythonPositionFacts("structured-callables",s,structured,values).find(f=>f.shape==="alias").positions,["parameter","result"]);
	assert.throws(()=>pythonPositionFacts("structured-callables",s,structured,values.replace('"variant", "alias"','"variant"')));
	assert.deepEqual(pythonPositionFacts("compounds",c,compound).find(f=>f.shape==="array").positions,["field"]);
	assert.throws(()=>pythonPositionFacts("compounds",c,compound.replace("same(copied.nested, nested)","pass")));
});

test("Ruby positions distinguish a compared Unit argument, transparent aliases and nested packet fields",()=>{
	const file=(suite,name="ruby.rb")=>readFileSync(new URL("../fixtures/"+suite+"-consumers/"+name,import.meta.url),"utf8");
	const primitive=file("callable"),structured=file("structured-callable"),compound=file("compound"),values=file("structured-callable","ruby-values.rb");
	const ir=callableReviewedIr(), all=rubyPositionFacts("callables",ir,primitive);
	assert.equal(all.length,19); assert.deepEqual(all.find(x=>x.shape==="unit").positions,["parameter","result","callback-parameter","callback-result"]);
	assert.throws(()=>rubyPositionFacts("callables",ir,primitive.replace("same(item, expected); seen << item; other","other")));
	const sir=structuredCallableReviewedIr(),alias=rubyPositionFacts("structured-callables",sir,structured,values).find(x=>x.shape==="alias");
	assert.deepEqual(alias.positions,["parameter","result"]);
	assert.throws(()=>rubyPositionFacts("structured-callables",sir,structured,values.replace("variant alias","variant")));
	const cir=compoundReviewedIr(),array=rubyPositionFacts("compounds",cir,compound).find(x=>x.shape==="array");
	assert.deepEqual(array.positions,["field"]);
	assert.throws(()=>rubyPositionFacts("compounds",cir,compound.replace("output = API.transform(original)","output = original")));
});

test("Ruby primitive callback coverage requires an after-move public caller tied to the gem receipt",()=>{
	const hash="a".repeat(64),row={profile: "ruby",sourceRemovedBeforeInstallation: true,offlineInstall: true,compilerFreePath: true,consumerSha256: hash,checks: 50912};
	const extra={receiptSha256: hash,caller: hash,interpreterSha256: hash,environmentSha256: hash,gemspecSha256: hash,packageFileSetSha256: hash,runs: [false,true].map(relocated=>({relocated,stdout: "callable-ruby-ok:50912\n"}))};
	const validate=(r,e)=>rubyCallerFacts("callables",r,e,hash);
	assert.equal(validate(row,extra).checks,50912);
	assert.throws(()=>validate(row,{...extra,runs: extra.runs.slice(0,1)}));
	assert.throws(()=>validate(row,{...extra,receiptSha256: "b".repeat(64)}));
	assert.throws(()=>validate({...row,checks: 50911},extra));
	assert.throws(()=>validate({...row,sourceRemovedBeforeInstallation: false},extra));
});

test("a repeated Ruby oracle position keeps its evidence; a conflicting batch adds nothing",()=>{
	const old={evidence: "native-oracle-corpus"},witness={evidence: "rubygems-callables"};
	const oldId="ruby/bool/ordinary-source/result",newId="ruby/bool/ordinary-source/callback-result";
	const batch=new Map([[newId,witness],[oldId,witness]]),ok=new Map([[oldId,old]]);
	assert.deepEqual(mergeRubyPositions(ok,batch),{previous: 1,added: 1}); assert.equal(ok.get(oldId),old);
	assert.equal(ok.get(newId),witness); assert.throws(()=>mergeRubyPositions(ok,batch));
	const bad=new Map([[oldId,{evidence: "unknown"}]]); assert.throws(()=>mergeRubyPositions(bad,batch)); assert.equal(bad.size,1);
});

test("only captured logs and ZIPs opt in to raw output on a CLI which supports it",()=>{
	const flag="--allow-escape-sequences";
	for(const endpoint of ["jobs/12/logs","artifacts/34/zip"])
	{
		assert.ok(candidateApiArgs(endpoint,"  "+flag+"  Allow terminal formatting").includes(flag));
		assert.ok(!candidateApiArgs(endpoint,"older gh api").includes(flag));
	}
	for(const endpoint of ["runs/12","jobs/12","artifacts/34","jobs/12/logs?query=1"]) assert.ok(!candidateApiArgs(endpoint,flag).includes(flag));
});

test("Python proof floors require two different interpreters, both relocations and arity recovery",()=>{
	// Synthetic runs probe the receipt validator; they contribute no ledger rows.
	const rows=["3.11.18","3.12.16"].map((version,i)=>{
		const result={version,argument: "arg0",values: [0,2147483647,4294967295],diagnostic: "keep() takes 1 positional argument but 3 were given",recovered: 42};
		const runs=[false,true].map(relocated=>({relocated,original: "direct-proof-python:1005\n",result}));
		return {version,interpreter: String(i).repeat(64),baseline: "a".repeat(64),environment: "b".repeat(64),innerReceipt: "f215dcf490f955a587413b5325d07b56309bcc9f48d17aab94069b690bff1551",runs};
	});
	checkProofPythonFloors(rows,"ordinary"); assert.throws(()=>checkProofPythonFloors(rows,"reviewed"));
	for(const change of [
		r=>{r.pop();},r=>{r[1].interpreter=r[0].interpreter;}
		, r=>{r[0].version="3.12.16";},r=>{r[1].runs.pop();}
		, r=>{r[1].runs[1].result.diagnostic="";}
		, r=>{r[1].runs[1].result.recovered=0;}
	]){
		const copy=structuredClone(rows); change(copy); assert.throws(()=>checkProofPythonFloors(copy,"ordinary"));
	}
});

test("Python ledger cannot substitute the original single-floor report for the installed two-floor receipt",()=>{
	const l=JSON.parse(receiptBytes("ledger")),name="direct-proof-language-python",pin=l.directProof.find(p=>p.key==="language-python");
	const check=(r,map)=>{const raw=Buffer.from(JSON.stringify(r));
		addDirectProofCells(map,{...l,directProof: [{...pin,sha256: sha256(raw)}]},k=>k===name ? raw : receiptBytes(k));
	};
	const map=new Map(); check(JSON.parse(receiptBytes(name)),map); assert.equal(map.size,4);
	for(const change of [
		r=>{delete r.supplement;},r=>{r.supplement.hosted.job.id++;}
		, r=>{r.routes[1].python.rows.pop();},r=>{r.routes[0].python.caller="";}
		, r=>{r.routes[0].python.archiveSha256=r.routes[1].python.archiveSha256;}
	]){
		const r=JSON.parse(receiptBytes(name)); change(r); assert.throws(()=>check(r,new Map()));
	}
});

test("a one-interpreter Perl producer does not count as the four-ABI installer matrix",()=>{
	const prebuilt=["36","38"].flatMap(api_version=>["","define"].map(useithreads=>({abi: {api_version,useithreads},path: api_version+"-"+useithreads})));
	const files=Object.fromEntries(prebuilt.map(p=>[p.path,"a".repeat(64)]));
	requireProofPerlVariants({prebuilt,files});
	for(const subset of [[prebuilt[3]],prebuilt.slice(0,3),[...prebuilt.slice(0,3),prebuilt[1]]])
		assert.throws(()=>requireProofPerlVariants({prebuilt: subset,files}));
	assert.throws(()=>requireProofPerlVariants({prebuilt,files: {}}));
	const l=JSON.parse(receiptBytes("ledger")), bytes=receiptBytes("direct-proof-perl-partial"), r=JSON.parse(bytes);
	assert.equal(sha256(bytes),"f25d79f4018d5820a7a4dab8f92c07a59a9093e84944cf0533a796a079eb6604");
	assert.equal(r.key,"language-perl"); assert.equal(r.hosted.job,147299313013); assert.equal(r.candidate,l.candidate);
	assert.deepEqual(r.routes.map(row=>row.verified.executions),[2,2]); assert.ok(!l.directProof.some(p=>p.key===r.key));
	const pin={key: r.key,sha256: sha256(bytes),job: r.hosted.job,upload: r.artifact.id,digest: r.artifact.digest,voComment: 5955};
	assert.throws(()=>addDirectProofCells(new Map(),{...l,directProof: [pin]},k=>k==="direct-proof-language-perl" ? bytes : receiptBytes(k)));
});

test("four ABI proof credit requires both CPAN deliveries and both package roles on each route",()=>{
	const l=JSON.parse(receiptBytes("ledger")), name="perl-proof-four-abi", map=new Map();
	addPerlProofCells(map,l,receiptBytes); assert.equal(map.size,4); assert.throws(()=>addPerlProofCells(map,l,receiptBytes));
	for(const mutate of [
		r=>{r.routes[0].installs.pop();},r=>{r.routes[1].installs[0].relocated=false;}
		, r=>{r.routes[1].installs[1].traces.runtime.operation="prebuilt-xs";}
		, r=>{r.routes[1].installs[7].configuration="5.36.3-threaded";}
		, r=>{r.routes[1].installs[0].probe="";}
		, r=>{r.routes[0].installs[0].traces.component.archive="";}
	]){
		const r=JSON.parse(receiptBytes(name)); mutate(r); const bytes=Buffer.from(JSON.stringify(r));
		assert.throws(()=>addPerlProofCells(new Map(),{...l,perlProof: {...l.perlProof,sha256: sha256(bytes)}},k=>k===name ? bytes : receiptBytes(k)));
	}
});

test("candidate integrity controls are bound to both original uploads, not to type positions",()=>{
	const l=JSON.parse(receiptBytes("ledger")), bytes=receiptBytes("handoff-integrity"), r=JSON.parse(bytes);
	assert.equal(sha256(bytes),l.handoffIntegrity.sha256);
	assert.equal(r.candidate,l.candidate); assert.equal(r.scope,"candidate-handoff-integrity-controls-no-type-positions");
	for(const [name,key,ids] of [
		["npm","npm-direct-corpus",["other-authoring-route","one-byte-archive-corruption","unsupported-receipt-schema"]]
		, ["nuget","nuget-corpus",["other-authoring-route","one-byte-archive-corruption","package-profile-runtime-disagreement","stale-detached-checksum"]]
	]){
		const raw=receiptBytes(key), source=JSON.parse(raw), checks=r.results[name];
		assert.equal(checks.base,sha256(raw)); assert.equal(checks.zip,source.hosted.artifact.sha256);
		assert.deepEqual(checks.positive,Object.fromEntries(source.results.callables.map(row=>[row.path,row.receipt])));
		assert.deepEqual(checks.mutations.map(i=>i.id),ids);
		assert.ok(checks.mutations.every(i=>i.rejected.length>0));
	}
});

test("Rust position review distinguishes actual Unit and alias callback inputs and copied fields",()=>{
	const fixtures=new URL("../fixtures/",import.meta.url);
	const load=f=>readFileSync(new URL(f+"-consumers/rust.rs",fixtures),"utf8");
	const positions=(f,ir,caller,key)=>rustPositionFacts(f,ir,caller).find(s=>s.shape===key).positions;
	const call=load("callable"), ir=callableReviewedIr(rustCallableSignatures);
	assert.deepEqual(positions("callables",ir,call,"unit"),["parameter","result","callback-parameter","callback-result"]);
	assert.throws(()=>rustPositionFacts("callables",ir,call.replace("same(&item, &value);","")));
	const structured=structuredCallableReviewedIr(), text=load("structured-callable");
	assert.deepEqual(positions("structured-callables",structured,text,"alias"),["parameter","result"]);
	const compound=compoundReviewedIr(), packet=load("compound");
	assert.deepEqual(positions("compounds",compound,packet,"array"),["field"]);
	assert.throws(()=>rustPositionFacts("compounds",compound,packet.replace("same(&copied.rows,","")));
});

test("Rust vendor manifests must match every registry checksum inside the delivered crate lock",()=>{
	const hash="a".repeat(64), lock='[[package]]\nname = "lib"\nversion = "1.0.0"\nsource = "registry+https://github.com/rust-lang/crates.io-index"\nchecksum = "'+hash+'"\n';
	const bytes=Buffer.from(JSON.stringify({package: hash,files: {"src/lib.rs": "b".repeat(64)}}));
	const pkg={directory: "lib-1.0.0",files: 1,checksum: hash,manifestSha256: sha256(bytes)};
	checkRustVendor(lock,{packages: [pkg]},()=>bytes);
	for(const packages of [[],[pkg,pkg],[{...pkg,checksum: "c".repeat(64)}],[{...pkg,files: 2}]])
		assert.throws(()=>checkRustVendor(lock,{packages},()=>bytes));
	assert.throws(()=>checkRustVendor(lock,{packages: [pkg]},()=>Buffer.from("{}")));
});

test("native oracle, Cargo and NuGet joins reject unobserved claims, even if a changed receipt is repinned",()=>{
	const config=JSON.parse(receiptBytes("ledger"));
	for(const [file,key,join,total,mutations] of [
		["native-oracle-corpus","nativeOracle",addOracleCells,328,[
			r=>{r.accepted[1].oracle="different";}
			, r=>{r.observations[0][1].pop();}
			, r=>{r.observations.push(["c/unit/ordinary-source/callback-result",["shop/unit","telemetry/unit"]]);}
			, r=>{r.observations.find(([id])=>id==="cpp/bool/ordinary-source/parameter")[1].push("shop/uint16-below");}
		]]
		, ["cargo-corpus","cargoCorpus",addRustCells,220,[
			r=>{r.scopes.callables[0].positions.pop();}
			, r=>{r.scopes["structured-callables"].find(x=>x.shape==="alias").positions.push("callback-parameter");}
			, r=>{r.results.compounds[0].facts.sourceFreeChecks=0;}
			, r=>{r.compiler.rustcSha256=r.compiler.cargoSha256;}
			, r=>{r.results.callables[1].lock="";}
		]]
		, ["nuget-corpus","nugetCorpus",addNugetCells,218,[
			r=>{r.scopes.callables[0].positions.push("callback-parameter");}
			, r=>{r.scopes["structured-callables"].find(x=>x.shape==="alias").positions.push("callback-result");}
			, r=>{r.results.compounds[1].path="ordinary-source";}
			, r=>{r.failures.push("failed fixture");}
		]]
	]){
		const map=new Map(); join(map,config,receiptBytes); assert.equal(map.size,total);
		assert.throws(()=>join(map,config,receiptBytes));
		for(const mutate of mutations)
		{
			const r=JSON.parse(receiptBytes(file)); mutate(r); const bytes=Buffer.from(JSON.stringify(r));
			assert.throws(()=>join(new Map(),{...config,[key]: {...config[key],sha256: sha256(bytes)}},()=>bytes));
		}
	}
});

test("the proof control cannot substitute an echoed command, skipped test, failed sibling, or retried upload",()=>{
	const r=JSON.parse(receiptBytes("proof-refusal-control")), h=r.hosted;
	const repo={full_name: "seanmorris/lean-bridge"};
	const run={
		id: h.run, path: h.workflow, run_attempt: h.attempt
		, repository: repo, head_repository: repo
		, head_sha: r.candidate
		, head_branch: "codex/vo1224-engine-inputs"
		, event: "workflow_dispatch"};
	const job={
		id: h.job, run_id: h.run, run_attempt: h.attempt
		, head_sha: r.candidate, name: h.name
		, started_at: h.started, completed_at: h.completed
		, status: "completed"
		, conclusion: "success"
		, labels: ["ubuntu-24.04"]
		, steps: [{name: "Prove fresh Lean erases closed proofs and refuses proof-valued APIs",conclusion: "success"}]};
	assert.deepEqual(candidateProofJob(run,job,"refusal"),h);
	for(const override of [{name: "another test"},{run_attempt: 2},{head_sha: "000"},{conclusion: "failure"},{steps: []}])
		assert.throws(()=>candidateProofJob(run,{...job,...override},"refusal"));
	assert.throws(()=>candidateProofJob({...run,repository: {full_name: "unrelated/fork"}},job,"refusal"));
	const lane=directProofErasureHostedLanes.find(l=>l.key==="npm");
	const steps=[{name: lane.steps.acceptance,conclusion: "success"},{name: lane.steps.upload,conclusion: "success"},{name: lane.steps.enforce,conclusion: "skipped"}];
	candidateProofJob(run,{...job,name: lane.job,steps},"npm");
	assert.throws(()=>candidateProofJob(run,{...job,name: lane.job,steps: steps.slice(1)},"npm"));
	const tap=readFileSync(new URL("proof-refusal-control.tap",current),"utf8");
	const npmTap=tap.replaceAll(r.test,"installed direct proof-erasure npm packages reproduce and relocate ordinary");
	checkProofRouteTap(npmTap,lane,"ordinary");
	assert.throws(()=>checkProofRouteTap(npmTap,lane,"reviewed"));
	assert.throws(()=>checkProofRouteTap(npmTap.replace("# skipped 0","# skipped 1"),lane,"ordinary"));
	assert.throws(()=>checkProofRouteTap(tap,lane,"ordinary"));
	const log=r.compiler+"\n"+tap; assert.equal(sha256(proofControlTap(Buffer.from(log)).tap),r.tapSha256);
	for(const bad of [tap,r.compiler+"\n"+r.test,log+tap,log.replace("# skipped 0","# skipped 1"),log.replace("ok 1 - ","not ok 1 - ")])
		assert.throws(()=>proofControlTap(Buffer.from(bad)));
});

test("JVM replay requires one exact copy of the uploaded report in the independent runner log", () => {
	const obj = {version: "observed"}, raw = JSON.stringify(obj,null,2)+"\n";
	const log = raw.trimEnd().split("\n").map(line=>"2026-12-07T14:00:01.123Z "+line).join("\r\n")+"\r\n";
	assert.deepEqual(loggedJvmCandidateReport(log,raw),obj);
	for(const bad of ["",log+log,log.replace("observed","unrelated"),log.replace("}","")])
		assert.throws(()=>loggedJvmCandidateReport(bad,raw));
	assert.throws(()=>loggedJvmCandidateReport(log,JSON.stringify(obj)));
});

test("reviewed ledger refuses edited, swapped, missing and duplicate receipts", () => {
	assert.equal(checkedCandidateSlices(ledger,read).size,17);
	assert.throws(()=>checkedCandidateSlices(ledger,p=>p==="javascript-owned-subtype" ? read("javascript") : read(p)));
	assert.throws(()=>checkedCandidateSlices(ledger,p=>p==="php" ? read("php-wasm") : read(p)));
	assert.throws(()=>checkedCandidateSlices({...ledger,candidate: "b".repeat(40)},read));
	for(const receipts of [ledger.receipts.slice(1),[...ledger.receipts,ledger.receipts[0]]])
		assert.throws(()=>checkedCandidateSlices({...ledger,receipts},read));
});

test("a field in one profile and one route cannot qualify a callback, different host or different route", () => {
	const evidence = "observed-subtype-field";
	const slice = {shape: "subtype",position: "field",evidence,voComment: 100};
	const slices = new Map([["one",[slice]]]);
	const stage = {state: "passed",evidence: [evidence]};
	const o = {
		id: "past", shapes: ["subtype"], profiles: ["one","two"]
		, path: "ordinary-source", positions: ["field","callback-result"]
		, stages: {packaging: stage,installedExecution: stage}
	};
	const doc = {
		shapes: [{id: "subtype",family: "checked-value"}]
		, profiles: [{id: "one"},{id: "two"}]
		, paths: ["ordinary-source","reviewed-ir"]
		, families: {"checked-value": {positions: o.positions}}
		, observations: [o],baseline: {exclusions: []}
	};
	const matches = ()=>[...candidateGapRows(doc,slices)].filter(r=>r.candidateSlices.length).map(r=>r.id);
	assert.deepEqual(matches(),["one/subtype/ordinary-source/field"]);
	doc.baseline.exclusions = [{profile: "one",shape: "subtype"}]; assert.deepEqual(matches(),[]);
	doc.baseline.exclusions = [];
	o.stages.packaging = {...stage,state: "limited"}; assert.deepEqual(matches(),[]);
	o.stages.packaging = {...stage,evidence: []}; assert.deepEqual(matches(),[]);
	doc.observations.push(o); assert.throws(matches,/Overlapping/);
});

test("the pinned full inventory reconciles every required cell and no exclusion", () => {
	const {candidate,families} = JSON.parse(execFileSync(process.execPath,["scripts/candidate-release-gaps.mjs","--candidate","95fcc027","--summary"]));
	assert.equal(candidate,ledger.candidate);
	const sum = k=>Object.values(families).reduce((n,f)=>n+f[k],0);
	assert.equal(sum("excluded"),0);
	assert.equal(sum("required"),6732);
	assert.equal(sum("historicalInstalledPassed"),5888);
	assert.equal(sum("withCandidateSlice"),180);
	assert.equal(families["checked-value"].withCandidateSlice,180);
	assert.equal(sum("withoutCandidateReceipt"),6552);
});

test("the repaired candidate does not inherit predecessor evidence or credit input cases to result-only packages", () => {
	const current = new URL("../candidate-226b7fe8/",dir);
	const bytes = name=>readFileSync(new URL(name+".json",current));
	const next = JSON.parse(bytes("ledger"));
	const slices = nominalCandidateSlices(next,bytes);
	assert.deepEqual([...slices.keys()],["node-javascript","node-typescript","browser-javascript","browser-react","browser-worker","python","c","cpp","java","kotlin"]);
	for(const [host,items] of slices)
	{
		const browser = host.startsWith("browser-"), python = host==="python", native = host==="c" || host==="cpp", jvm = host==="java" || host==="kotlin";
		assert.ok(items.every(s=>s.voComment===(jvm ? 5932 : native ? 5930 : python ? 5928 : browser ? 5926 : 5924)));
		assert.ok(items.every(s=>s.evidence.startsWith("nominal-primitive-subtype-"+(jvm ? "jvm-" : native ? "native-" : python ? "python-" : browser ? "browser-" : "npm-"))));
		assert.equal(items.length,8);
		assert.ok(items.every(s=>s.shape==="subtype" && ["parameter","result","field"].includes(s.position)));
		assert.deepEqual(items.filter(s=>s.evidence.includes("result-only")).map(s=>[s.position,s.path]),
			[["result","ordinary-source"],["result","reviewed-ir"]]);
	}
	assert.throws(()=>nominalCandidateSlices(next,()=>read("javascript")));
	assert.throws(()=>nominalCandidateSlices({...next,candidate: ledger.candidate},bytes));
	const changed = JSON.parse(bytes("nominal-subtype-npm"));
	changed.routes[1].producerCommit = ledger.candidate;
	const raw = Buffer.from(JSON.stringify(changed));
	assert.throws(()=>nominalCandidateSlices({...next,nominalSubtypeNpm: {sha256: sha256(raw)}},()=>raw));
	const mutations = [
		row=>row.engines.pop(),row=>row.profiles.pop(),row=>row.browserExecutions--
		, row=>{row.archiveSha256.component = "f".repeat(64);}
		, row=>{row.receiptSha256 = "e".repeat(64);}
	];
	for(const change of mutations)
	{
		const bad = JSON.parse(bytes("nominal-subtype-browser"));
		change(bad.routes[0]);
		const edited = Buffer.from(JSON.stringify(bad));
		const pin = {...next.nominalSubtypeBrowser,sha256: sha256(edited)};
		assert.throws(()=>nominalCandidateSlices({...next,nominalSubtypeBrowser: pin},p=>p==="nominal-subtype-browser" ? edited : bytes(p)));
	}
	const comparison = JSON.parse(bytes("predecessor-reconciliation"));
	assert.equal(comparison.predecessor,ledger.candidate); assert.equal(comparison.candidate,next.candidate);
	assert.notEqual(comparison.engines[next.candidate].identitySha256,comparison.engines[ledger.candidate].identitySha256);
	const expected = [...ledger.receipts, {lane: "javascript-owned-subtype",...ledger.npmOwnedSubtype}];
	assert.deepEqual(comparison.previousReceipts.map(r=>[r.lane,r.receiptSha256]),expected.map(r=>[r.lane,r.sha256]));
	assert.ok(comparison.previousReceipts.every(r=>r.currentComponentMatches===0));
	assert.equal(comparison.carriedForward,0);
});

test("portable specialization credit rejects swapped callers, lost relocation and untested instance choices",()=>{
	const read=n=>readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/"+n+".json",import.meta.url)),name="portable-specializations";
	const ledger=JSON.parse(read("ledger")),m=new Map();assert.equal(addPortableSignatureCells(m,ledger,read),18);
	assert.throws(()=>addPortableSignatureCells(m,ledger,read));assert.equal(m.size,18);
	for(const mutate of [
		x=>{x.rows.ruby.runs[0].source=x.rows.python.runs[0].source;}
		, x=>{x.rows.ruby.runs[0].observations[1].relocated=false;}
		, x=>{x.rows.python.runs[1].version=x.rows.python.runs[0].version;}
		, x=>{x.rows.rust.runs[0].probes.recovery=false;}
		, x=>{x.contract.applications.chooseWord=x.contract.applications.chooseText;}
		, x=>{x.archives.pop();}
	]){
		const r=JSON.parse(read(name)),x=r.routes[1];mutate(x);
		for(const [h,row] of Object.entries(x.rows))row.observation=sha256(canonicalJson(h==="python"?row.runs:row.runs[0]));
		const b=canonicalJson(r),out=new Map(),pin={...ledger.portableSpecializations,sha256: sha256(b)};
		assert.throws(()=>addPortableSignatureCells(out,{...ledger,portableSpecializations: pin},n=>n===name?b:read(n)));assert.equal(out.size,0);
	}
});

test("Python credit requires the exact four wheel selections on both interpreter floors", () => {
	const current = new URL("../candidate-226b7fe8/",dir);
	const bytes = name=>readFileSync(new URL(name+".json",current));
	const name = "nominal-subtype-python", next = JSON.parse(bytes("ledger"));
	assert.throws(()=>nominalCandidateSlices(next,p=>p===name ? bytes("nominal-subtype-npm") : bytes(p)),/Wrong nominal-Subtype python receipt/u);
	for(const change of [
		r=>r.routes.pop(),r=>r.routes[2].minors.pop(),r=>r.routes[0].executions--
		, r=>{r.routes[3].producerCommit = ledger.candidate;}
		, r=>{r.routes[0].runtime.arch = "arm64";}
		, r=>{r.routes[1].handoff.archivePath = "bundle.tgz";}
		, r=>{r.routes[0].receiptSha256 = "";}
		, r=>{r.routes[0].counts.rejections = 0;}
	]) {
		const receipt = JSON.parse(bytes(name)); change(receipt);
		const edited = Buffer.from(JSON.stringify(receipt)), pin = {...next.nominalSubtypePython,sha256: sha256(edited)};
		assert.throws(()=>nominalCandidateSlices({...next,nominalSubtypePython: pin},p=>p===name ? edited : bytes(p)));
	}
});

test("direct Subtype credits only parameters, with two original builds and a fresh installed caller per author route",()=>{
	const l=JSON.parse(receiptBytes("ledger")),m=new Map(),routes=["ordinary-source","reviewed-ir"];
	assert.equal(addDirectSubtypeCells(m,{},receiptBytes),0);
	assert.equal(addDirectSubtypeCells(m,l,receiptBytes),10);
	assert.deepEqual([...m.keys()].sort(),["dotnet","ruby","rust","php-native","perl"].flatMap(h=>routes.map(r=>h+"/subtype/"+r+"/parameter")).sort());
	const collision=new Map([["perl/subtype/reviewed-ir/parameter",42]]);
	assert.throws(()=>addDirectSubtypeCells(collision,l,receiptBytes));assert.equal(collision.size,1);
	for(const lane of ["native","perl"])
{
		const raw=receiptBytes(lane+"-direct-subtype"),r=JSON.parse(raw),route=routes[0];
		const changes=[
			v=>{v.candidate=v.producer;}
			, v=>{v.hosted.attempt++;}
			, v=>{v.log=v.comparison;}
			, v=>{delete v.records["reviewed-ir"];}
			, v=>{v.records[route].upload=v.records["reviewed-ir"].upload;}
			, v=>{v.records[route].release.sourceTree=r.candidate;}
			, v=>{const x=v.records[route];x.originals.second=x.originals.first;x.group.trials[1]=x.group.trials[0];}];
		if(lane==="native")changes.push(v=>{delete v.records[route].fresh.ruby;},v=>{v.records[route].fresh.rust.observations[1].outputs[1]="0\n";},
			v=>{v.records[route].fresh["php-native"].observations[1].cold.strict="forged";},v=>{v.records[route].packages.nuget.archive=r.comparison;});
		else changes.push(v=>{v.records[route].fresh.installs.pop();},v=>{v.records[route].fresh.installs[1].mode="prebuilt-only";},
			v=>{v.records[route].fresh.installs[3].traces.runtime.operation="prebuilt-xs";},v=>{v.records[route].packages.component.requires=[];},
			v=>{v.records[route].fresh.installs[7].relocated[1]="ok\n";});
		for(const change of changes)
{const bad=structuredClone(r);change(bad);assert.throws(()=>directSubtypeKeys(bad,lane));}
		const p=structuredClone(l);p[lane+"DirectSubtype"].verification.artifact++;
		const out=new Map();assert.throws(()=>addDirectSubtypeCells(out,p,receiptBytes));assert.equal(out.size,0);
}
});

test("recursive Envelope credit requires both native packages, both originals and the downstream reinstall",()=>{
	const l=JSON.parse(receiptBytes("ledger")),r=JSON.parse(receiptBytes("recursive-envelope")),route="ordinary-source",m=new Map();
	assert.equal(addEnvelopeCells(m,{},receiptBytes),0);assert.equal(addEnvelopeCells(m,l,receiptBytes),4);
	assert.deepEqual([...m.keys()].sort(),["dotnet","php-native"].flatMap(h=>["ordinary-source","reviewed-ir"].map(k=>h+"/recursive/"+k+"/field")).sort());
	const collision=new Map([["php-native/recursive/reviewed-ir/field",42]]);assert.throws(()=>addEnvelopeCells(collision,l,receiptBytes));assert.equal(collision.size,1);
	for(const edit of [
		x=>{x.hosted.attempt++;}
		, x=>{x.records[route].upload=x.records["reviewed-ir"].upload;}

		, x=>{x.records[route].release.contract.sites[0].member="other";}
		, x=>{x.records[route].originals.second=x.records[route].originals.first;}
		, x=>{delete x.records[route].fresh.dotnet;}
		, x=>{x.records[route].fresh["php-native"].observations[1].cold.strict="forged";}
		, x=>{x.records[route].packages.nuget.component=x.comparison;}
		, x=>{x.records[route].release.receipt=x.comparison;}]){
		const bad=structuredClone(r);edit(bad);assert.throws(()=>envelopeReceiptKeys(bad));
		}
	const changed=structuredClone(l);changed.recursiveEnvelope.verification.artifact++;assert.throws(()=>addEnvelopeCells(new Map(),changed,receiptBytes));
});

test("CPAN packet fields require six authenticated originals and four ABIs in both install modes",()=>{
	const l=JSON.parse(receiptBytes("ledger")),r=JSON.parse(receiptBytes("perl-packet-fields")),m=new Map();
	assert.equal(addPerlPacketCells(m,{},receiptBytes),0);assert.equal(addPerlPacketCells(m,l,receiptBytes),10);
	const routes=["ordinary-source","reviewed-ir"];
	assert.deepEqual([...m.keys()].sort(),["result","tuple","alias","variant","list"].flatMap(shape=>routes.map(route=>"perl/"+shape+"/"+route+"/field")).sort());
	const collision=new Map([["perl/list/reviewed-ir/field",42]]);assert.throws(()=>addPerlPacketCells(collision,l,receiptBytes));assert.equal(collision.size,1);
	for(const edit of [
		x=>{x.upload.id++;}
		, x=>{x.release.contract[0].member="other";}
		, x=>{x.originals.second=x.originals.first;}

		, x=>{x.fresh.installs.pop();}
		, x=>{x.fresh.installs[1]=x.fresh.installs[0];}
		, x=>{x.packages.runtime.archive=x.packages.component.archive;}]){
		const bad=structuredClone(r);edit(bad.records.variants["reviewed-ir"]);assert.throws(()=>perlPacketReceiptKeys(bad));
		}
	const changed=structuredClone(l);changed.perlPacketFields.verification.artifact++;assert.throws(()=>addPerlPacketCells(new Map(),changed,receiptBytes));
});

test("Station counts one host-object field per host and route, with two identities and both original tests",()=>{
	const l=JSON.parse(receiptBytes("ledger")),r=JSON.parse(receiptBytes("station-fields")),m=new Map();
	assert.equal(addStationCells(m,{},receiptBytes),0);assert.equal(addStationCells(m,l,receiptBytes),4);
	assert.deepEqual([...m.keys()].sort(),["php-native","ruby"].flatMap(h=>["ordinary-source","reviewed-ir"].map(k=>h+"/host-object/"+k+"/field")).sort());
	const collision=new Map([["ruby/host-object/reviewed-ir/field",42]]);assert.throws(()=>addStationCells(collision,l,receiptBytes));assert.equal(collision.size,1);
	for(const edit of [
		x=>{x.upload.id++;}
		, x=>{x.facts.reviewed.sites.members.pop();}
		, x=>{x.originals[1].tap=x.originals[0].tap;}

		, x=>{x.fresh.ordinary.moved="not observed";}
		, x=>{x.fresh.reviewed.client=x.fresh.reviewed.archive;}
		, x=>{x.facts.ordinary.files=x.comparison;}]){
		const bad=structuredClone(r);edit(bad.records.ruby);assert.throws(()=>stationReceiptKeys(bad));
		}
	const changed=structuredClone(l);changed.stationFields.verification.artifact++;assert.throws(()=>addStationCells(new Map(),changed,receiptBytes));
});

test("Rust closes only two host-object fields with both genuine Gauge builds and both relocated callers",()=>{
	const l=JSON.parse(receiptBytes("ledger")),r=JSON.parse(receiptBytes("rust-pair-fields")),m=new Map();
	assert.equal(addRustPairCells(m,{},receiptBytes),0);assert.equal(addRustPairCells(m,l,receiptBytes),2);
	assert.deepEqual([...m.keys()],["rust/host-object/ordinary-source/field","rust/host-object/reviewed-ir/field"]);
	const duplicate=new Map([["rust/host-object/reviewed-ir/field",true]]);
	assert.throws(()=>addRustPairCells(duplicate,l,receiptBytes));assert.equal(duplicate.size,1);
	for(const edit of [
		x=>{x.upload.id++;}
		, x=>{x.records.comparison.trials.reverse();}
		, x=>{x.records.semantic.releases.reviewed.contract.fields.pop();}

		, x=>{x.records.fresh.ordinary.calls[0].wrongOwnerRejected=false;}
		, x=>{x.records.fresh.reviewed.calls[1].relocated="not run";}
		, x=>{x.records.fresh.reviewed.calls.reverse();}
		, x=>{x.records.semantic.clients.ordinary[0].graph.registry=x.comparison;}]){
		const bad=structuredClone(r);edit(bad);assert.throws(()=>rustPairReceiptKeys(bad,rustPairAuthority));
		}
	const bad=structuredClone(l);bad.rustPairFields.verification.artifact++;assert.throws(()=>addRustPairCells(new Map(),bad,receiptBytes));
});

test("CPAN recursive Envelope admits only the installed field on two independently verified routes",()=>{
	const l=JSON.parse(receiptBytes("ledger")),r=JSON.parse(receiptBytes("perl-recursive-envelope")),m=new Map();
	assert.equal(addPerlEnvelopeCells(m,{},receiptBytes),0);assert.equal(addPerlEnvelopeCells(m,l,receiptBytes),2);
	assert.deepEqual([...m.keys()],["perl/recursive/ordinary-source/field","perl/recursive/reviewed-ir/field"]);
	const collision=new Map([["perl/recursive/reviewed-ir/field",true]]);
	assert.throws(()=>addPerlEnvelopeCells(collision,l,receiptBytes));assert.equal(collision.size,1);
	for(const change of [
		x=>x.upload.id++
		, x=>x.originals.second.installs.pop()
		, x=>x.group.trials.reverse()

		, x=>x.release.contract.sites[0].member="left"
		, x=>x.runtimeModule=x.release.receipt
		, x=>x.fresh.installs[1].relocated.boundary.recovered=3
		, x=>x.fresh.installs[0].interpreter.executableSha256=x.release.binding
		, x=>x.packages.component.requires=[]]){
		const bad=structuredClone(r);change(bad.records["ordinary-source"]);assert.throws(()=>verifyPerlEnvelopeReceipt(bad));
		}
	const changed=structuredClone(l);changed.perlRecursiveEnvelope.verification.job++;assert.throws(()=>addPerlEnvelopeCells(new Map(),changed,receiptBytes));
});

test("PHP-Wasm credits only callback parameters and results from both independently reinstalled refinements",()=>{
	const ledger=JSON.parse(receiptBytes("ledger")),exact=new Map();
	assert.equal(addZendCallbackCells(exact,{},receiptBytes),0);
	assert.equal(addZendCallbackCells(exact,ledger,receiptBytes),8);
	const keys=["fin","subtype"].flatMap(shape=>["ordinary-source","reviewed-ir"].flatMap(route=>
		["callback-parameter","callback-result"].map(position=>["php-wasm",shape,route,position].join("/"))));
	assert.deepEqual([...exact.keys()],keys);
	const collided=new Map([[keys.at(-1),true]]);
	assert.throws(()=>addZendCallbackCells(collided,ledger,receiptBytes));assert.equal(collided.size,1);
	for(const mutate of [x=>x.fresh[0].sha256=x.fresh[0].original
		, x=>x.routes["ordinary-source"].trials.first.clients["php-wasm"].rows[1].executions.pop()
		, x=>x.routes["reviewed-ir"].trials.second.release.contract[0].direction="host"
		, x=>x.routes["reviewed-ir"].packages.zend.archives.runtime=x.routes["ordinary-source"].packages.zend.archives.api]){
		const r=JSON.parse(receiptBytes("zend-callback-subtype"));mutate(r);assert.throws(()=>verifyZendCallbackSuite(r,"subtype"));
		}
	const failed=new Map(),altered=structuredClone(ledger);altered.zendRefinedCallbacks.sha256="0".repeat(64);
	assert.throws(()=>addZendCallbackCells(failed,altered,receiptBytes));assert.equal(failed.size,0);
	const switchSuite=n=>receiptBytes(n==="zend-callback-subtype"?"zend-callback-fin":n);
	assert.throws(()=>addZendCallbackCells(failed,ledger,switchSuite));assert.equal(failed.size,0);
});

test("Gauge and Inspector add exactly two Perl field positions after both complete install matrices",()=>{
	const l=JSON.parse(receiptBytes("ledger")),r=JSON.parse(receiptBytes("perl-pair-fields"));
	const keys=["perl/host-object/ordinary-source/field","perl/host-object/reviewed-ir/field"],accepted=new Map();
	assert.equal(addPerlPairFieldCells(accepted,{},()=>assert.fail("not proposed")),0);
	assert.equal(addPerlPairFieldCells(accepted,l,receiptBytes),2);assert.deepEqual([...accepted.keys()],keys);
	const collision=new Map([[keys[1],"prior"]]);assert.throws(()=>addPerlPairFieldCells(collision,l,receiptBytes));
	assert.deepEqual([...collision],[[keys[1],"prior"]]);
	const changes=[
		v=>{v.installs.pop();}
		, v=>{v.installs[1].loc=v.installs[0].loc;}
		, v=>{v.installs[0].roles[1].Gauge.xs=v.installs[0].roles[1].Inspector.xs;}
		, v=>{v.installs[1].roles[0].Runtime.operation="prebuilt-xs";}
		, v=>{v.installs[0].loaded.reverse();v.installs[0].loaded[1]="0".repeat(64);}
		, v=>{v.behavior[1]=v.behavior[0];}
		, v=>{v.facts["reviewed-ir"].sites.position="callback-result";}
		, v=>{v.uploads.second=v.uploads.first;}
	];
	for(const change of changes)
{const v=structuredClone(r);change(v);assert.throws(()=>perlPairFieldKeys(v));}
	const wrong=structuredClone(l);wrong.perlPairFields.verification.job=r.job;
	assert.throws(()=>addPerlPairFieldCells(new Map(),wrong,receiptBytes));
});

test("CPAN synchronous cursors require both archives, every forced XS installation, and the independent replay", () => {
	const ledger=JSON.parse(receiptBytes("ledger")),r=JSON.parse(receiptBytes("perl-immediate")),accepted=new Map();
	const keys=["perl/iterator/ordinary-source/signature","perl/iterator/reviewed-ir/signature"];
	assert.equal(addPerlCursorCells(accepted,{},()=>assert.fail("not proposed")),0);
	assert.equal(addPerlCursorCells(accepted,ledger,receiptBytes),2);assert.deepEqual([...accepted.keys()],keys);
	const collision=new Map([[keys[1],"prior"]]);assert.throws(()=>addPerlCursorCells(collision,ledger,receiptBytes));assert.deepEqual([...collision],[[keys[1],"prior"]]);
	for(const change of [
		v=>{v.installs.pop();}
		, v=>{v.installs.reverse();}
		, v=>{v.behavior.observation.units=[];}
		, v=>{v.installs[1].roles[1].Dials.operation="prebuilt-xs";}
		, v=>{v.installs[0].fresh="0".repeat(64);}
		, v=>{v.facts["reviewed-ir"].packs.Dials=v.facts["ordinary-source"].packs.Dials;}
		, v=>{v.uploads.second=v.uploads.first;}
	]){const bad=structuredClone(r);change(bad);assert.throws(()=>perlCursorKeys(bad));}
	const stale=structuredClone(ledger);stale.perlImmediate.verification.job=r.job;assert.throws(()=>addPerlCursorCells(new Map(),stale,receiptBytes));
});

test("the release gap report counts individual required positions, not browser engines, builds or assertions", () => {
	const {candidate,families} = JSON.parse(execFileSync(process.execPath,["scripts/candidate-release-gaps.mjs","--summary"]));
	assert.equal(candidate,"226b7fe8db2bfef130b0587bcfabd9b218e1f759");
	assert.equal(families["checked-value"].withCandidateSlice,618);
	assert.equal(families.generic.withCandidateSlice,152);
	assert.equal(families.primitive.withCandidateSlice,3230);
	assert.equal(families.collection.withCandidateSlice,1514);
	assert.equal(families.proof.withCandidateSlice,170);
	assert.equal(families.proof.expectedCompilerRefusals,34);
	assert.equal(Object.values(families).reduce((n,f)=>n+f.withCandidateSlice,0),6522);
	assert.equal(Object.values(families).reduce((n,f)=>n+f.withoutCandidateReceipt,0),210);
	assert.deepEqual([families.identity,families.effect,families.delivery].map(f=>[f.historicalInstalledPassed,f.additionalPreviouslyQualified,f.withCandidateSlice]),[[74,606,608],[0,102,102],[0,136,128]]);
	const readme=readFileSync(new URL("README.md",current),"utf8");
	const totals=Object.values(families).reduce((t,f)=>[t[0]+f.withCandidateSlice,t[1]+f.required,t[2]+f.withoutCandidateReceipt],[0,0,0]);
	const [covered,required,missing]=totals,refused=families.proof.expectedCompilerRefusals;
	assert.ok(readme.includes("**"+covered.toLocaleString("en-US")+" of "+required.toLocaleString("en-US")+" cases**"),"Update the published coverage total");
	assert.ok(readme.includes("Of the "+missing+" without an installed receipt, "+(missing-refused)+" need consumer evidence; the other "+refused+" are proof-valued"),"Update the remaining cases");
	assert.equal(Object.values(families).reduce((n,f)=>n+f.withoutHistoricalWitness,0),0);
});

test("expected proof refusals reference one compiler check, not 34 installed calls",()=>{
	const candidate=JSON.parse(receiptBytes("ledger")).candidate,control=receiptBytes("proof-refusal-control");
	const tap=readFileSync(new URL("proof-refusal-control.tap",current)),audit=execFileSync("git",["show",candidate+":"+proofAuditPath]);
	const map=candidateProofRefusals(candidate,audit,control,tap);
	assert.equal(map.size,34);assert.ok([...map.keys()].every(k=>k.endsWith("/result")));
	assert.equal(new Set([...map.values()].map(r=>r.job)).size,1);
	for(const bad of [[candidate,audit,control,Buffer.concat([tap,tap])],[candidate,tap,control,tap],["other",audit,control,tap]])
		assert.throws(()=>candidateProofRefusals(...bad));
	const rows=execFileSync(process.execPath,["scripts/candidate-release-gaps.mjs","--gaps","perl"]).toString().trim().split("\n").map(line=>JSON.parse(line));
	assert.deepEqual(rows.filter(r=>r.compilerRefusal).map(r=>[r.path,r.position,r.candidateSlices,r.compilerRefusal.job]).sort(),[
		["ordinary-source","result",[],147286094177]
		, ["reviewed-ir","result",[],147286094177]
	]);
});

test("native ledger rejects single-host, incomplete, or substituted C/C++ package evidence", () => {
	const current = new URL("../candidate-226b7fe8/",dir), name = "nominal-subtype-native";
	const bytes = key=>readFileSync(new URL(key+".json",current));
	const next = JSON.parse(bytes("ledger")), profiles = ["c","cpp"];
	// Synthetic inputs test the join only; they are never written to the release ledger.
	const make = () => ({
		schemaVersion: 1,candidate: next.candidate
		, scope: "nominal-primitive-subtype-native"
		, routes: ["ordinary","reviewed"].flatMap(route=>["full","result-only"].map(mode=>({
			route,mode,producerCommit: next.candidate,profiles
			, executions: 4,initialExecutions: 2
			, counts: Object.fromEntries(profiles.map(p=>[p,nominalPrimitiveSubtypeNativeCounts[p][mode]]))
			, runtime: {platform: "linux",arch: "x64",glibc: "2.39"}
			, floor: "2.38",dispatchObserved: false
			, receiptSha256: "a".repeat(64),tapSha256: "b".repeat(64)
			, packages: profiles.map(profile=>({
				profile
				, artifact: {path: "archives/nominalprimitivesubtypes-1.0.0-"+profile+".tar.gz",sha256: "c".repeat(64),bytes: 1}
				, receiptSha256: "d".repeat(64),packageFileSetSha256: "e".repeat(64)
			}))
		})))
	});
	const check = receipt => {
		const raw = Buffer.from(JSON.stringify(receipt)), pin = {voComment: 1,sha256: sha256(raw)};
		return nominalCandidateSlices({...next,nominalSubtypeNative: pin},k=>k===name ? raw : bytes(k));
	};
	const slices = check(make());
	for(const host of profiles)
	{
		const items = slices.get(host);
		assert.equal(items.length,8);
		assert.deepEqual(items.filter(s=>s.evidence.includes("result-only")).map(s=>s.position),["result","result"]);
	}
	for(const mutate of [
		r=>r.routes.pop(),r=>r.routes[0].packages.pop()
		, r=>{r.routes[0].profiles = ["cpp","c"];}
		, r=>{r.routes[0].packages[1].artifact.path = r.routes[0].packages[0].artifact.path;}
		, r=>{r.routes[1].packages[1].packageFileSetSha256 = "";}
		, r=>{r.routes[0].counts.c = r.routes[0].counts.cpp;}
		, r=>{r.routes[0].initialExecutions = 1;}
		, r=>{r.routes[0].producerCommit = ledger.candidate;}
	]) {
		const receipt = make(); mutate(receipt); assert.throws(()=>check(receipt));
	}
});
