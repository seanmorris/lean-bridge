/** @file Isolate field, selection and package substitutions; synthetic controls do not qualify a release. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import test from "node:test";
import { generateGmpProjection } from "../../src/backends/c/gmp-projection.mjs";
import { generateCppBindingPackage } from "../../src/backends/cpp/generate.mjs";
import { canonicalJson,sha256 } from "../../src/capsule/node.mjs";
import { addNativeFieldCells } from "../../scripts/lib/candidate-native-field-cells.mjs";
import { assertNativeFieldOrigin,nativeFieldOrigin as lane,nativeFieldSteps } from "../../scripts/lib/candidate-native-field-origin.mjs";
import { nativeNestedWitness } from "../../scripts/lib/candidate-native-field-replay.mjs";
import { nativeCollectionExecution } from "../../scripts/lib/candidate-native-collection.mjs";
import { corpusCandidate } from "../../scripts/lib/candidate-npm-corpus.mjs";
import { nestedCheckedRecordNativeCaller,nestedCheckedRecordNativeReview,nestedCheckedRecordNativeCounts as counts } from "./nested-checked-record-native-fixture.mjs";
import { nativeCollectionConsumer } from "./native-collection-consumers.mjs";
import { primitiveFields } from "./record-fixture.mjs";

const historical=JSON.parse(execFileSync("git",["show",corpusCandidate+":docs/evidence/native-collections-20260921.json"],{maxBuffer: 8<<20}));
const sha=sha256("fixture, not a receipt"),hosts=["c","cpp"];
const shell=(suite,upload)=>({schemaVersion: 1,scope: "installed-native-fields",candidate: corpusCandidate,suite,verifier: lane.verifier,log: sha,hosted: {run: lane.run,job: lane.job,attempt: 1,conclusion: "failure",upload,digest: "sha256:"+sha,bytes: 100}});
const join=(records,map=new Map())=>{
	const pins={},files={};for(const r of records)
	{
		const bytes=canonicalJson(r);files[r.suite]=bytes;
		pins[r.suite]={upload: r.hosted.upload,digest: r.hosted.digest,sha256: sha256(bytes),voComment: 1};
	}
	return addNativeFieldCells(map,{candidate: corpusCandidate,nativeFieldCorpus: pins},k=>files[k]);
};

test("the actual native checked declarations, not just their Nat wire types, witness their named fields",async()=>{
	const records=[];let id=10;
	for(const route of ["ordinary","reviewed"]) for(const mode of ["full","result-only"])
	{
		const ir=nestedCheckedRecordNativeReview(mode),callers={},packages=[],archives={},byHost={};
		for(const h of hosts)
		{
			const header=h==="c" ? generateGmpProjection(ir).files["include/detail/nestedcheckedrecords_gmp.h"] : generateCppBindingPackage(ir)["include/nestedcheckedrecords.hpp"];
			const client=await nestedCheckedRecordNativeCaller(h,route,mode),positions=nativeNestedWitness(ir,h,mode,header,client);
			assert.throws(()=>nativeNestedWitness(ir,h,mode,header.replace(" word"," linked"),client));
			if(mode==="full") assert.throws(()=>nativeNestedWitness(ir,h,mode,header,client.replaceAll("0.packet.digit is not below its Fin 10 bound","ignored")));
			const path="archives/nestedcheckedrecords-1.0.0-"+h+".tar.gz";archives[path]=sha;
			packages.push({profile: h,artifact: {path,sha256: sha},receiptSha256: sha,packageFileSetSha256: sha});
			callers[h]={source: sha256(client),header: sha256(header),runtime: sha,executable: sha,positions};byHost[h]=counts[h][mode];
		}
		const facts={route,mode,producerCommit: corpusCandidate,profiles: hosts,floor: "2.38",maxLoad: 12,runtime: {platform: "linux",arch: "x64",glibc: "2.39"},executions: 4,initialExecutions: 2,packages,counts: byHost};
		const controls={recordControls: route==="ordinary" ? 31 : 33,reportControls: 34,resourceControls: 5,modelControls: 4,packageControls: 2};
		const build={archives,bindingIrSha256: sha,modelSha256: sha,receiptSha256: sha256(route+mode)};
		records.push({...shell("native-nested-"+route+"-"+mode,id++),test: "0c5b7ea2908debf382c5b23d31d3d47012ad97dfed69fb29dd1b18da0367911a",report: sha,verification: sha,tap: sha,facts,controls,build,callers});
	}
	assert.equal(join(records.slice(0,1)),0);assert.equal(join(records.slice(0,2)),10);assert.equal(join(records),20);
	const altered=structuredClone(records);altered[3].callers.cpp.positions.push("fin/field");const empty=new Map();
	assert.throws(()=>join(altered,empty));assert.equal(empty.size,0);
});

test("native copied fields deduplicate existing oracle cells and reject a missing host or field",async()=>{
	const suite="native-collections",rows=[],prior=new Map();
	for(const e of historical.executions)
	{
		const {profile,path}=e,exec=nativeCollectionExecution(e,await nativeCollectionConsumer(profile));
		rows.push({...exec,profile,path,archive: e.packages[0].artifacts[0],manifest: sha,runtime: e.packages[0].runtimeIdentity,binding: e.bindingIrSha256,model: e.modelSha256,sourceTree: e.sourceTreeSha256,receipt: e.receiptSha256,fields: [...Object.values(primitiveFields),"array","record"]});
		for(const s of ["bool","string","nat","int","array"]) prior.set([profile,s,path,"field"].join("/"),{evidence: "native-oracle-corpus"});
	}
	const r={...shell(suite,1),test: "9ee9f02940989b9d4965bdd511c06929015c4e9ef6310b56966202f09cd45ffa",comparison: sha,originals: {first: {tap: sha,report: sha},second: {tap: sha,report: sha}},rows};
	assert.equal(join([r]),84);assert.equal(join([r],new Map(prior)),64);
	for(const edit of [x=>x.rows.pop(),x=>x.rows[3].fields.pop(),x=>{x.rows[2].caller=x.rows[1].caller;}])
	{
		const bad=structuredClone(r),m=new Map(prior);edit(bad);assert.throws(()=>join([bad],m));assert.deepEqual(m,prior);
	}
});

test("a successful upload for a failed comparison or a different branch is not certification",()=>{
	const s="native-collections",v=lane.verifier,repo={full_name: "seanmorris/lean-bridge"};
	const run={id: lane.run,repository: repo,head_repository: repo,path: ".github/workflows/candidate-native-fields.yml",event: "create",head_branch: "ci/vo1224-native-fields/"+v,head_sha: v,run_attempt: 1,status: "completed",conclusion: "failure"};
	const names=["Check out the verifier","Check out the immutable candidate","Install the pinned Lean toolchain and native compilers",nativeFieldSteps[s],"Retain "+s+" originals"];
	const job={id: lane.job,run_id: lane.run,run_attempt: 1,head_sha: v,status: "completed",conclusion: "failure",name: "Installed C and C++ scalar and checked record fields",labels: ["ubuntu-24.04"],started_at: "2026-12-08T12:00:00Z",completed_at: "2026-12-08T13:00:00Z",steps: names.map(name=>({name,conclusion: "success"}))};
	const a={id: 1,expired: false,created_at: "2026-12-08T12:40:00Z",workflow_run: {id: lane.run,head_sha: v},name: "candidate-"+s+"-"+corpusCandidate+"-"+v,digest: "sha256:"+sha,size_in_bytes: 10};
	assertNativeFieldOrigin(s,run,job,a);assert.throws(()=>assertNativeFieldOrigin(s,{...run,head_branch: "master"},job,a));
	assert.throws(()=>assertNativeFieldOrigin("native-nested-ordinary-full",run,job,a));job.steps[3].conclusion="failure";assert.throws(()=>assertNativeFieldOrigin(s,run,job,a));
});
