/** @file Reopen the actual Gauge build upload, then compile and run the original downstream programs independently. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {hostLanes,replayNativeHost,verifiedNativeHost} from "./lib/successor-native-host-uploads.mjs";
import {singleSuccessorUpload} from "./lib/successor-one-upload.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {gaugeNative,gaugeCmake} from "./lib/successor-gauge-contract.mjs";
import {checkGaugeTrial,inspectGauge} from "./lib/successor-native-host-fields.mjs";
import {originalGaugeSdk} from "./lib/repaired-gauge-builds.mjs";
import {checkGaugeInstalls,gaugeRepairVerifier} from "./lib/repaired-gauge-installs.mjs";
import {replayNativeCallbackInstall} from "./lib/repaired-callback-sdk-install.mjs";
import {nativeUnitImage} from "./lib/repaired-native-unit-installs.mjs";
import {measureStockNativeCompilers} from "./lib/stock-native-compiler.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
const args=process.argv.slice(2),fixed=args[0]==="--private-client-path";if(fixed)args.shift();
const [out,mode,...extra]=args,repair=mode==="--repair";assert.ok(out&&(repair?extra.length===3:mode==="--control"&&!extra.length));
const [run,job]=extra.map(Number);if(repair)assert.ok([run,job].every(n=>Number.isSafeInteger(n)&&n>0));
const original=await originalGaugeSdk(),name="host-fields",lane={...hostLanes[name],...repair?{run,job,tag: "repaired-sites-host-fields",verifier: gaugeRepairVerifier,artifactProduct: workshopPackageProduct}:{}};
const {a,events,log}=singleSuccessorUpload(lane),compilers=measureStockNativeCompilers(),applications=[];
const hosted={run: lane.run,job: lane.job,attempt: 1,upload: a.id,bytes: a.size_in_bytes,digest: a.digest,log: sha256(log)};
const producer=await withBoundedCandidateArchive(a,null,lane.maxMiB,async root=>{
	const data=await replayNativeHost(root,name,events,repair),p={scope: (repair?"repaired":"successor")+"-installed-"+name,hosted,...data};
	if(!repair)
{assert.deepEqual(p,original);verifiedNativeHost(p,name);}
	for(const {row,selected} of p.passes.first)
{
		const {host: h,route}=row,folder=join(root,"first",h,route),fresh=await inspectGauge(folder,h,route);
		assert.deepEqual([fresh.row,fresh.selected],[row,selected]);
		const caller=await readFile(new URL("../tests/fixtures/"+h+"-host-record/consumer."+h,import.meta.url)),expected=gaugeNative[h];assert.equal(sha256(caller),expected.caller);
		const trial=await replayNativeCallbackInstall("gauge-fields",{...row,gauge: {project: gaugeCmake(h),output: expected.output}},fresh.archivePath,caller,selected,null,undefined,fixed);
		checkGaugeTrial(trial,row,selected);applications.push({host: h,route,caller: sha256(caller),trial});console.log("Verified",h,route,"stock Gauge owners and relocated providers");
}
	return p;
});
const result={scope: "independent-c-cpp-gauge-fields",product: producer.product,image: nativeUnitImage,compilers,producer: sha256(canonicalJson(producer)),hosted,applications};
await checkGaugeInstalls(producer,result);
if(repair)await writeFile(extra[2],canonicalJson(producer),{flag: "wx"});
const b=canonicalJson(result);await writeFile(out,b,{flag: "wx"});console.log("Verified",mode,"Gauge receipt",sha256(b));
