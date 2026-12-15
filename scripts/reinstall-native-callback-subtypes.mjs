/** @file Install the exact earlier or repaired C and C++ SDKs in an offline compiler image, before and after relocation. */
import assert from "node:assert/strict";
import {readFile,realpath,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../src/release/package-set-receipt.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {nativeSubtypeInputs} from "./lib/candidate-native-callback-subtype.mjs";
import {checkStockSubtype} from "./lib/successor-native-subtype.mjs";
import {nativeSubtypeControl,repairedNativeSubtypeInputs,repairedNativeSubtypeCalls} from "./lib/repaired-native-subtype-controls.mjs";
import {checkStockSubtypeObservations,stockSubtypePositions} from "./lib/successor-subtype-upload.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {replayNativeCallbackInstall} from "./lib/repaired-callback-sdk-install.mjs";
import {nativeUnitImage} from "./lib/repaired-native-unit-installs.mjs";
import {checkNativeSubtypeDelivery} from "./lib/repaired-native-subtype-installs.mjs";
import {measureStockNativeCompilers} from "./lib/stock-native-compiler.mjs";
const args=process.argv.slice(2),privateClientPath=args.at(-1)==="--fixed-client-path";if(privateClientPath)args.pop();
const [root,out,mode,producer,...extra]=args;assert.ok(root&&out&&!extra.length&&(mode==="--control"?!producer:mode==="--repair"&&producer));
assert.equal(process.env.LEAN_BRIDGE_NATIVE_REPLAY_IMAGE,nativeUnitImage);
const history=await nativeSubtypeControl(),source=await nativeSubtypeInputs(await realpath(root),workshopPackageProduct);repairedNativeSubtypeInputs(history,source);
const current=mode==="--repair"?JSON.parse(await readFile(producer)):history,hosts=["c","cpp"],routes=["ordinary","reviewed"],rows=[],compilers=measureStockNativeCompilers();
if(mode==="--repair")
{
	assert.deepEqual([current.scope,current.candidate,current.verifier],["repaired-stock-c-family-callback-subtypes",workshopPackageProduct,"e4ecf5a8fa7704b0bc707603bd052027c7bd557f"]);
	assert.deepEqual(checkStockSubtypeObservations(current),stockSubtypePositions(history));
	for(const t of current.trials)for(const route of routes)repairedNativeSubtypeCalls(history,t.pass,route,t.packs[route],current.observations[t.pass].traces[route]);
}
for(const route of routes)
{
	const upload=current.hosted.uploads["first-"+route],packs=current.trials[0].packs[route];assert.deepEqual(packs,current.trials[1].packs[route]);
	await withBoundedCandidateArchive({id: upload.upload,size_in_bytes: upload.bytes,digest: upload.digest},null,220,async handoff=>{
		const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,"package-set-receipt.json")});assert.equal(result.receiptSha256,packs.receipt);
		assert.equal(receipt.source.treeSha256,source.authors[route].tree);assert.deepEqual(receipt.packages.map(p=>p.target).sort(),hosts);
		for(const h of hosts)
{
			const f=packs.packs[h],pkg=receipt.packages.find(p=>p.target===h),caller=Buffer.from(source.callerBytes(source.review,h));
			assert.deepEqual([pkg.name,pkg.version,pkg.artifacts,sha256(caller)],["callbacksubtypes","1.0.0",[f.archive],f.caller]);
			const row={
				profile: h
				, path: route
				, callbackSubtype: true
				, archive: f.archive
				, caller: f.caller
				, receipt: packs.receipt
				, manifest: f.manifest
				, binding: packs.binding
				, runtime: packs.runtime
				, checks: f.checks
				, libraries: Object.keys(f.libraries).sort()
				, stdout: sha256("callback-subtype-native-ok:"+f.checks+"\n")};
			const t=await replayNativeCallbackInstall("callback-subtype",row,join(handoff,f.archive.path),caller,f.libraries,null,undefined,privateClientPath);
			if(privateClientPath)assert.equal(t.clientBuildDirectory,"/tmp/callback-sdk-repro/app");
			checkStockSubtype(t,row,f.libraries);
			for(const pass of ["first","second"])for(const k of ["archive","caller","receipt","manifest","binding","unchangedExecutables","buildTree","installed","relocated","reoccupied"])
				assert.deepEqual(t[k],current.observations[pass].traces[route][h][k]);
			rows.push({route,profile: h,upload,row,trial: t});console.log("Verified",mode,route,h,"pkg-config and CMake before and after relocation");
}
	});
}
const result={scope: "independent-c-cpp-callback-subtype-installations",product: current.candidate,producer: sha256(canonicalJson(current)),hosted: current.hosted,log: current.log,image: nativeUnitImage,compilers,rows,...privateClientPath?{clientPath: "fixed-in-private-tmpfs"}:{}};
await checkNativeSubtypeDelivery(current,result);const b=canonicalJson(result);
await writeFile(out,b,{flag: "wx"});console.log("C-family callback Subtype install receipt",sha256(b));
