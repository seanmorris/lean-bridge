/** @file Independently check the immutable ownership job and inspect its uploads without running code from them. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {nativeArtifactPaths} from "../src/build/native-artifacts.mjs";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {singleSuccessorUpload} from "./lib/successor-one-upload.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {checkSecondReceipt} from "./lib/successor-subtype-upload.mjs";
import {ownerProduct,ownerHarness,ownerOrigin,repairedOwnerOrigin,inspectOwnerBuild,verifiedOwnershipPositions} from "./lib/successor-owned-native.mjs";
import {nativePerlNewPositions} from "./lib/candidate-native-perl-pair-cells.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {repairedOwnerInputs,checkOwnerBuildRoots} from "./lib/repaired-owner-builds.mjs";
import {reinstallOwnerClients} from "./lib/repaired-owner-installs.mjs";

const args=process.argv.slice(2),repair=args[0]==="--repair",controls=args[0]==="--controls";if(repair||controls)args.shift();
const fixed=(repair||controls)&&args[0]==="--private-client-path";if(fixed)args.shift();
const [output,saved,...extra]=args;assert.ok(output&&!extra.length);
const origin=repair?repairedOwnerOrigin:ownerOrigin,{verifier}=origin,selection="native-ownership",tag=repair?"repaired-owned-native":"unified-owned-native",product=repair?workshopPackageProduct:ownerProduct,harness=repair?product:ownerHarness;
const lane={
	...origin,tag,only: selection,artifactProduct: product
	, artifactPrefix: ""
	, workflow: "successor-native-ownership.yml"
	, title: "C and C++ ownership from two independent package builds"
	, setup: ["Check out the verifier and frozen caller identities",...repair?[]:["Check out only the repaired test harness"],"Check out the immutable product","Preflight product, harness and both author routes"]
	, execution: "Build, install, move and recheck both package sets"
	, uploadStep: "Retain original callers' results and the two package manifests"
	, requireSuccess: true,maxMiB: 470
};
const {a,log,events,run,job}=singleSuccessorUpload(lane);
if(repair)assert.deepEqual(job.steps.filter(s=>s.name==="Check out only the repaired test harness").map(s=>s.conclusion),["skipped"]);
const hash=v=>sha256(canonicalJson(v)),git=(id,p)=>execFileSync("git",["show",id+":"+p]),read=p=>git(product,p);
const hosted={run: run.id,job: job.id,attempt: 1,upload: a.id,bytes: a.size_in_bytes,digest: a.digest,log: sha256(log)};
const positions=nativePerlNewPositions("native").sort();assert.equal(positions.length,28);
const observed=await withBoundedCandidateArchive(a,saved,lane.maxMiB,async root=>{
	const raw=await readFile(join(root,"comparison.json")),r=JSON.parse(raw),inventory=["comparison.json"],order=[];
	assert.equal(raw.toString(),canonicalJson(r));assert.deepEqual([r.schemaVersion,r.product,r.verifier,r.harness],[1,product,verifier,harness]);
	const inputs={};for(const path of repair?Object.keys(repairedOwnerInputs):["tests/owned-checked-record-native-packaging.test.mjs",...["copied-fixture-install","owned-native-relocation","pkg-config-arguments"].map(f=>"tests/helpers/"+f+".mjs")])inputs[path]=sha256(git(harness,path));
	assert.deepEqual(r.inputs,inputs);assert.notEqual(r.roots.first,r.roots.second);
	for(const pass of ["first","second"])
	{
		const dir=join(root,pass),first=join(root,"first");assert.match(r.roots[pass],/^[0-9a-f]{64}$/u);
		const actual=await inspectOwnerBuild(dir,read,first,product);assert.deepEqual(actual,r.results[pass]);
		inventory.push(pass+"/report.json",pass+"/run.tap");order.push("Owned native "+pass+" started "+r.roots[pass]);
		if(repair)order.push("Owner actual builds "+pass+" "+hash(r.builds[pass]));
		order.push("Owned native "+pass+" verified "+hash(actual));
		for(const [route,set] of Object.entries(actual.sets))
		{
			const hand=join("evidence",route,"handoff");for(const f of ["package-set-receipt.json","package-set-receipt.json.sha256"])inventory.push(join(pass,hand,f));
			if(pass==="first")for(const archive of Object.values(set.archives))inventory.push(join(pass,hand,archive.path));
			else await checkSecondReceipt(join(first,hand),join(dir,hand),set.receipt);
		}
	}
	assert.deepEqual(r.results.first.sets,r.results.second.sets);assert.deepEqual(r.results.first.sites,r.results.second.sites);order.push("Owned native paired "+sha256(raw));
	if(repair)checkOwnerBuildRoots(r.builds,r.results);
	assert.deepEqual(events.filter(s=>/^Owned native (first|second) (started|verified) |^Owned native paired |^Owner actual builds /u.test(s)),order);
	assert.deepEqual(await nativeArtifactPaths(root),inventory.sort());
	const receipt={...r,scope: repair?"repaired-stock-native-ownership":"successor-stock-native-ownership",hosted,positions};verifiedOwnershipPositions(receipt,repair);
	if(controls)assert.equal(hash(receipt),"ff37a49a1109d481aee6ad0942801b38d26913a025aebcf0f4b921343270bff7");
	if(repair||controls)
	{
		const independent=await reinstallOwnerClients(receipt,root,read,fixed);
		return controls?{scope: "historical-stock-native-ownership-installs",parent: hash(receipt),independent}:{...receipt,independent};
	}
	return receipt;
});
await writeFile(output,canonicalJson(observed),{flag: "wx"});
console.log(controls?"Eight earlier stock installations verified; no repaired positions credited":"Verified all four ownership APIs from two independent releases; 28 deployment positions");
