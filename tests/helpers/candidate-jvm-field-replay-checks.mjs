/** @file Check JVM field attribution and failure handling without promoting historical/synthetic records. */
import assert from "node:assert/strict";
import test from "node:test";
import { canonicalJson,sha256 } from "../../src/capsule/node.mjs";
import { addJvmFieldCells } from "../../scripts/lib/candidate-jvm-field-cells.mjs";
import { jvmCollectionFields } from "../../scripts/lib/candidate-jvm-field-replay.mjs";
import { jvmNestedWitness } from "../../scripts/lib/candidate-jvm-nested-replay.mjs";
import { assertNativeFieldOrigin,jvmFieldOrigin as lane,jvmFieldSteps,nativeFieldOrigin } from "../../scripts/lib/candidate-native-field-origin.mjs";
import { corpusCandidate } from "../../scripts/lib/candidate-npm-corpus.mjs";
import { jvmCollectionConsumer } from "./jvm-collection-fixture.mjs";
import { collectionReviewedIr } from "./collection-fixture.mjs";
import { nestedCheckedRecordJvmReview,nestedCheckedRecordJvmCaller,nestedCheckedRecordJvmCounts } from "./nested-checked-record-jvm-fixture.mjs";

const sha=sha256("test-only"),hosts=["java","kotlin"],paths=["ordinary-source","reviewed-ir"];
const shell=(suite,upload)=>({candidate: corpusCandidate,schemaVersion: 1,scope: "installed-jvm-fields",suite,verifier: lane.verifier,log: sha,hosted: {run: lane.run,job: lane.job,attempt: 1,upload,digest: "sha256:"+sha,conclusion: "failure",bytes: 100}});
const join=(rows,exact=new Map())=>{
	const pins={},files={};for(const r of rows)
	{
		files[r.suite]=canonicalJson(r);pins[r.suite]={upload: r.hosted.upload,digest: r.hosted.digest,voComment: 1,sha256: sha256(files[r.suite])};
	}
	return addJvmFieldCells(exact,{candidate: corpusCandidate,jvmFieldCorpus: pins},n=>files[n]);
};

test("a green C++ upload or a skipped Maven comparison cannot satisfy the Maven field gate",()=>{
	const suite="jvm-collections",v=lane.verifier,repo={full_name: "seanmorris/lean-bridge"};
	const run={id: lane.run,repository: repo,head_repository: repo,path: ".github/workflows/candidate-jvm-fields.yml",event: "create",head_branch: "ci/vo1224-jvm-fields/"+v,head_sha: v,run_attempt: 1,status: "completed",conclusion: "failure"};
	const names=["Check out the verifier","Check out the immutable candidate","Run actions/setup-java@v4","Install the pinned Lean, Java and Kotlin toolchains",jvmFieldSteps[suite],"Retain "+suite+" originals"];
	const job={id: lane.job,run_id: lane.run,run_attempt: 1,head_sha: v,status: "completed",conclusion: "failure",name: "Installed Java and Kotlin scalar and checked record fields",labels: ["ubuntu-24.04"],started_at: "2026-12-08T12:00:00Z",completed_at: "2026-12-08T13:00:00Z",steps: names.map(name=>({name,conclusion: "success"}))};
	const upload={id: 1,expired: false,created_at: "2026-12-08T12:45:00Z",workflow_run: {id: lane.run,head_sha: v},name: "candidate-"+suite+"-"+corpusCandidate+"-"+v,digest: "sha256:"+sha,size_in_bytes: 1000};
	assertNativeFieldOrigin(suite,run,job,upload);assert.throws(()=>assertNativeFieldOrigin(suite,run,{...job,id: nativeFieldOrigin.job},upload));
	job.steps[4].conclusion="skipped";assert.throws(()=>assertNativeFieldOrigin(suite,run,job,upload));
});

test("copied JVM fields require the archive's actual scalar layout and the typed field mutations",()=>{
	const ir=collectionReviewedIr(),prior=new Map(),routes=paths.map(path=>{
		const callers={};for(const h of hosts)
		{
			const source=jvmCollectionConsumer(h),fields=jvmCollectionFields(ir,h,source);
			assert.throws(()=>jvmCollectionFields(ir,h,source.replaceAll("change(scalar, i, different[i])","scalar")));
			const bad=structuredClone(ir);bad.types.find(t=>t.id==="lean:Records.Primitives").fields.pop();assert.throws(()=>jvmCollectionFields(bad,h,source));
			callers[h]={source: sha256(source),signatures: sha,documentation: sha,classes: {Packet: sha,Primitives: sha,Single: sha},checks: 100001,calls: 4001,rejected: 30,checkpoints: 251,compilerRejections: 8,fields};
			for(const s of ["nat","string","array"]) prior.set([h,s,path,"field"].join("/"),{evidence: s==="array" ? "jvm-array-field" : "structured-payload-fields"});
		}
		return {path,archive: sha256(path),pom: sha,receipt: sha,source: sha,binding: sha,model: sha,runtime: sha,manifest: sha,callers};
	});
	const r={...shell("jvm-collections",1),test: "e1007d554fa57bb87e35ada938e95e24938ecbdb4dcf5b5d2c3dc49e74ca703f",originals: {first: {tap: sha,report: sha},second: {tap: sha,report: sha}},comparison: sha,routes};
	assert.equal(join([r],new Map(prior)),72);
	for(const edit of [v=>{delete v.routes[1].callers.kotlin;},v=>v.routes[1].callers.java.fields.pop(),v=>{v.routes[1].archive=v.routes[0].archive;},v=>{v.hosted.job++;}])
	{const bad=structuredClone(r),m=new Map(prior);edit(bad);assert.throws(()=>join([bad],m));assert.deepEqual(m,prior);}
});

test("checked Maven positions require both API selections for each route and source-free executions of both callers",async()=>{
	const rows=[];let id=10;
	for(const route of ["ordinary","reviewed"]) for(const mode of ["full","result-only"])
	{
		const callers={},ir=nestedCheckedRecordJvmReview(mode),counts={executions: 6};
		for(const k of ["checks","rejections","hostRejections","recoveries","snapshots"]) counts[k]=hosts.reduce((n,h)=>n+3*nestedCheckedRecordJvmCounts[h][mode][k],0);
		for(const h of hosts)
		{
			const source=await nestedCheckedRecordJvmCaller(h,route,mode),api="public org.leanbridge.nestedcheckedrecords."+(h==="java" ? "" : "kotlin.")+"Packet(java.math.BigInteger, java.math.BigInteger);";
			const positions=jvmNestedWitness(ir,h,mode,api,source);assert.throws(()=>jvmNestedWitness(ir,h,mode,api+"\npublic int linked();",source));
			if(mode==="full") assert.throws(()=>jvmNestedWitness(ir,h,mode,api,source.replaceAll("0.packet.digit","0.word")));
			callers[h]={source: sha256(source),classpath: sha,api: sha256(api),counts: nestedCheckedRecordJvmCounts[h][mode],positions};
		}
		const build={receiptSha256: sha256(route+mode),bindingIrSha256: sha,modelSha256: sha,compiledSha256: sha,archives: {"archives/nestedcheckedrecords-1.0.0.jar": sha,"archives/nestedcheckedrecords-1.0.0.pom": sha}};
		rows.push({...shell("jvm-nested-"+route+"-"+mode,id++),test: "95bdf280e4bc6505c62679efe97d5eae942336ae4e45fc669928d200f5544f43",route,mode,build,report: sha,verification: sha,tap: sha,tools: sha,runtime: sha,counts,callers});
	}
	assert.equal(join(rows.slice(0,1)),0);assert.equal(join(rows.slice(0,2)),10);assert.equal(join(rows),20);
	const bad=structuredClone(rows);bad[3].counts.executions--;const empty=new Map();assert.throws(()=>join(bad,empty));assert.equal(empty.size,0);
});
