/** @file Protect proof erasure's runtime arity, negative control and available downstream link methods. */
import assert from "node:assert/strict";
import test from "node:test";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {defaultsProduct,defaultsProfiles} from "../scripts/lib/successor-native-defaults.mjs";
import {proofPositions,proofSources,proofTrees} from "../scripts/lib/successor-proof-sdks.mjs";
import {proofSdkUploadSpec,verifiedDefaultsPositions} from "../scripts/lib/successor-native-defaults-upload.mjs";

const samples=()=>Object.entries(proofTrees).flatMap(([kind,trees])=>Object.entries(trees).flatMap(([route,tree])=>defaultsProfiles(kind).map(profile=>{
	const wit=kind==="wit",stem="directprooferasure-1.0.0-"+profile,binary=sha256("binary"),id=sha256(kind+route),stdout=sha256("direct-proof-"+profile+":1005\n");
	const libs=["libdirectprooferasure.so","libcomponent_01234567890123456789.so","liblean_bridge_native.so","libleanshared.so",...wit?["libwasmtime.so","libdirectprooferasure_wasmtime.so"]:[]];
	const providers=Object.fromEntries(libs.map(n=>[n,sha256(n)])),at=p=>Object.fromEntries(libs.map(n=>[n,{sha256: providers[n],file: p+"/lib/"+n}]));
	const stages=["installed","moved","reoccupied"],deployment=Object.fromEntries(stages.map(s=>[s,{binary,stdout,providers: at((s==="installed"?profile:profile+"-relocated")+"/"+stem)}]));
	const stock=wit?null:{binaries: {"proof-pkg": binary,"proof-config": binary},stages: Object.fromEntries(stages.map(s=>[s,Object.fromEntries(["proof-pkg","proof-config"].map(m=>[m,at(s==="installed"?stem:"moved sdk")]))]))};
	const rejection={rejected: true,relocated: true,...wit?{suppliedArguments: 3,diagnostic: "Unknown export, invalid WIT input or 16 MiB conversion limit"}:{diagnostic: "too many arguments"}};
	const facts=wit?{profile,checks: 1005,rejectedProofArguments: 1,executions: 2}:{profiles: ["c","cpp"],checks: 2010,rejectedProofArguments: 2,executions: 4};
	return {profile,route,tree,stem,binary,providers,caller: proofSources[profile],deployment,stock,rejection,proofSlots: 0,runtimeParameters: 1,receipt: id,model: id,report: id,binding: id,manifest: id,header: id,runtime: id,archive: {path: "archives/"+stem+".tar.gz",sha256: sha256(stem+route),bytes: 64},summary: {...facts,route,producerCommit: defaultsProduct}};
})));
test("all three SDKs erase the proof on both author routes, without crediting proof returns or refusals",()=>{
	const ids=proofPositions(samples());assert.deepEqual(ids,Object.keys(proofSources).flatMap(h=>["ordinary-source","reviewed-ir"].flatMap(r=>["parameter","signature"].map(s=>[h,"proof",r,s].join("/")))));
});
test("missing CMake callers, relocated loader overrides, extra runtime proof slots and absent negative controls do not qualify",()=>{
	for(const change of [r=>{delete r[0].stock.binaries["proof-config"];},r=>{r[1].stock.stages.reoccupied=r[1].stock.stages.installed;},r=>{r[4].deployment.moved.binary=sha256("relinked");},r=>{r[5].rejection.rejected=false;},r=>{r[0].proofSlots=1;},r=>{r[1].runtimeParameters=3;},r=>{r[5]=r[4];}])
	{const rows=samples();change(rows);assert.throws(()=>proofPositions(rows));}
});
test("proof receipts are bound to their own job, pinned tests, four TAPs and exact deployment IDs",()=>{
	const {lane,harness,scope,testsPin}=proofSdkUploadSpec,rows=samples(),positions=proofPositions(rows);
	const taps=Object.fromEntries(["native","wit"].flatMap(k=>["ordinary","reviewed"].map(r=>[k+"/"+r,sha256(k+r)])));
	const data={product: defaultsProduct,harness,verifier: lane.verifier,tests: testsPin,taps,rows};
	const hosted={run: lane.run,job: lane.job,attempt: 1,upload: 1,bytes: 42,log: sha256("log"),digest: "sha256:"+sha256("zip")};
	const receipt={...data,scope,hosted,positions,comparison: sha256(canonicalJson(data))};
	assert.deepEqual(verifiedDefaultsPositions(receipt,proofSdkUploadSpec),positions);assert.throws(()=>verifiedDefaultsPositions(receipt));
	for(const mutate of [r=>{r.hosted.job++;},r=>{r.hosted.attempt=2;},r=>{r.scope="successor-installed-native-defaults";},r=>{r.tests.native=r.tests.wit;},r=>{delete r.taps["wit/reviewed"];},r=>{r.comparison=sha256("different");},r=>{r.positions.push("c/proof/ordinary-source/result");}])
	{const r=structuredClone(receipt);mutate(r);assert.throws(()=>verifiedDefaultsPositions(r,proofSdkUploadSpec));}
});
