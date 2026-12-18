/** @file Reconcile the four independent recursive author builds with the original hosted uploads and execution events. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {nativeArtifactPaths} from "../src/build/native-artifacts.mjs";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {singleSuccessorUpload} from "./lib/successor-one-upload.mjs";
import {inspectRecursiveSdk,recursiveOrigin,recursiveRoutes,recursiveSdkFixture,recursiveSdkProduct,recursiveSdkSuite,verifiedRecursiveSdkPositions} from "./lib/successor-recursive-sdk.mjs";
import {recursiveRepairOrigin,repairedRecursiveInstalls} from "./lib/repaired-recursive-sdk.mjs";
import {replayNativeCallbackInstall} from "./lib/repaired-callback-sdk-install.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {nativeUnitImage} from "./lib/repaired-native-unit-installs.mjs";
import {checkValueTrial} from "./lib/successor-native-values.mjs";

const args=process.argv.slice(2),repair=args[0]==="--repair";if(repair)args.shift();
const fixed=args[0]==="--private-client-path";if(fixed)args.shift();
const [output,saved,...extra]=args;assert.ok(output&&!extra.length);
const product=repair?workshopPackageProduct:recursiveSdkProduct,image=process.env.LEAN_BRIDGE_NATIVE_REPLAY_IMAGE;
if(repair)assert.match(image,/^sha256:[a-f0-9]{64}$/u);
if(fixed)assert.equal(image,nativeUnitImage);
const lane={
	...repair?recursiveRepairOrigin:recursiveOrigin
	, artifactPrefix: "",artifactProduct: product
	, tag: (repair?"repaired":"unified")+"-recursive-sdk",only: recursiveSdkSuite
	, workflow: "successor-recursive-sdk.yml"
	, title: "Recursive C and C++ callers using pkg-config and CMake"
	, setup: ["Check out the verifier and historical caller identities","Check out the immutable product","Install Lean and verify both original author fixtures"]
	, execution: "Build twice and run unchanged callers before and after relocating the SDKs"
	, uploadStep: "Retain original SDKs, receipts and provider traces"
	, requireSuccess: true,maxMiB: 285
};
const {a,log,events}=singleSuccessorUpload(lane),fixture=await recursiveSdkFixture();
const observed=await withBoundedCandidateArchive(a,saved,lane.maxMiB,async root=>{
	const raw=await readFile(join(root,"comparison.json")),r=JSON.parse(raw),inventory=["comparison.json"],order=[],trials={},installs={};
	assert.equal(raw.toString(),canonicalJson(r));assert.deepEqual([r.product,r.verifier],[product,lane.verifier]);let build=0;
	for(const pass of ["first","second"])
	{
		trials[pass]={};const rows=[];
		for(const route of recursiveRoutes)
		{
			order.push("Recursive "+pass+" "+route+" building "+r.roots[build++]);
			const path=join(pass,route),dir=join(root,path),first=join(root,"first",route);
			for(const file of ["package-set-receipt.json","package-set-receipt.json.sha256","model.json"])
			{
				inventory.push(join(path,file));
				if(pass==="second")assert.deepEqual(await readFile(join(dir,file)),await readFile(join(first,file)));
			}
			rows.push(...await inspectRecursiveSdk(dir,first,route,fixture,async row=>{
				const name=row.profile+"-deployment.json",bytes=await readFile(join(dir,name)),value=JSON.parse(bytes);
				assert.equal(bytes.toString(),canonicalJson(value));inventory.push(join(path,name));
				if(pass==="first")inventory.push(join(path,row.archive.path));
				if((repair||fixed)&&pass==="first")
				{
					const trial=await replayNativeCallbackInstall(recursiveSdkSuite,{...row,recursiveSdk: true},join(first,row.archive.path),fixture.sources[row.profile],row.selected,null,undefined,fixed);
					if(fixed)assert.equal(trial.clientBuildDirectory,"/tmp/callback-sdk-repro/app");
					checkValueTrial(trial,row,recursiveSdkSuite,row.selected);
					installs[route+"/"+row.profile]=trial;
				}
				order.push("Recursive "+pass+" "+route+" "+row.profile+" "+row.checks+" "+row.archive.sha256);
				trials[pass][route+"/"+row.profile]=value;return value;
			}));
			if(repair)order.push("Recursive capture "+pass+" "+route+" "+sha256(canonicalJson(r.captures[build-1])));
		}
		assert.deepEqual(rows,r.rows);
	}
	order.push("Recursive paired "+sha256(raw));
	assert.deepEqual(events.filter(s=>/^Recursive (first |second |capture |paired )/u.test(s)),order);
	assert.deepEqual(await nativeArtifactPaths(root),inventory.sort());
	return {...r,comparison: sha256(raw),trials,...repair||fixed?{installs,image}:{}};
});
const hosted={run: lane.run,job: lane.job,attempt: 1,upload: a.id,bytes: a.size_in_bytes,digest: a.digest,log: sha256(log)};
const receipt={...observed,scope: (repair?"repaired":"successor")+"-stock-recursive-sdk",hosted};
if(repair)await repairedRecursiveInstalls(receipt);else await verifiedRecursiveSdkPositions(receipt);
await writeFile(output,canonicalJson(receipt),{flag: "wx"});console.log("Verified 24 deployed recursive and nested alias positions; no recursive field was credited");
