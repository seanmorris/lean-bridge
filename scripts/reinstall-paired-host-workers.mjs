/** @file Verify the original producer, reconstruct both SDKs and run both link orders without the author's checkout. */
import assert from "node:assert/strict";
import {mkdtemp,rm,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {fileURLToPath} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {hostLanes,replayNativeHost,verifiedNativeHost} from "./lib/successor-native-host-uploads.mjs";
import {singleSuccessorUpload} from "./lib/successor-one-upload.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {inspectWorker,workerRoutes,workerOrders} from "./lib/successor-native-worker-sdk.mjs";
import {checkWorkerPair,originalNativeWorker} from "./lib/repaired-native-worker-builds.mjs";
import {nativeUnitImage} from "./lib/repaired-native-unit-installs.mjs";
import {measureStockNativeCompilers} from "./lib/stock-native-compiler.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {cpanConsumerModules,runOfflineLinuxConsumer} from "./lib/repaired-perl-tariff-container.mjs";
import {checkPairedWorkerInstall} from "./lib/repaired-paired-worker-installs.mjs";
import {repairedNativeHostVerifier} from "./lib/repaired-native-host-verifier.mjs";
const [h,out,mode,...extra]=process.argv.slice(2),repair=mode==="--repair";assert.ok(["c","cpp"].includes(h)&&out&&(repair?extra.length===3:mode==="--control"&&!extra.length));
const [run,job]=extra.map(Number);if(repair)assert.ok([run,job].every(n=>Number.isSafeInteger(n)&&n>0));
const old=await originalNativeWorker(h),name="host-worker-"+h,lane={...hostLanes[name],...repair?{run,job,tag: "repaired-sites-"+name,verifier: repairedNativeHostVerifier,artifactProduct: workshopPackageProduct}:{}};
const {a,events,log}=singleSuccessorUpload(lane),compiler=measureStockNativeCompilers()[h],pairs=[];
const hosted={run: lane.run,job: lane.job,attempt: 1,upload: a.id,bytes: a.size_in_bytes,digest: a.digest,log: sha256(log)};
const repo=fileURLToPath(new URL("../",import.meta.url)),worker=join(repo,"scripts/stock-native-worker-host.mjs"),modules=cpanConsumerModules(repo,[worker]);
const caller=join(repo,"tests/fixtures/static-host-workers/consumer."+h),support=h==="c"?[join(repo,"tests/fixtures/c-host-members/consumer.c")]:[];
const current=await withBoundedCandidateArchive(a,null,lane.maxMiB,async root=>{
	const data=await replayNativeHost(root,name,events,repair),p={scope: (repair?"repaired":"successor")+"-installed-"+name,hosted,...data};
	if(!repair)
{assert.deepEqual(p,old);verifiedNativeHost(p,name);}
	const sdks={};for(const [i,route] of workerRoutes.entries())
{
		const {sdk,facts}=await inspectWorker(join(root,"first",route),h,route);assert.deepEqual(facts,p.passes.first.builds[i].facts);sdks[route]=sdk;
}
	const scratch=await mkdtemp(join(tmpdir(),"stock-paired-worker-"));try
{
		for(const route of ["ordinary","reviewed"])
{
			const input=join(scratch,route+".json"),workshop=sdks[route],peer=sdks.peer,b=canonicalJson({h,route,workshop,peer}),pin=sha256(b);
			await writeFile(input,b,{flag: "wx"});
			const result=runOfflineLinuxConsumer(worker,[input,pin,caller,...support],[...modules,input,caller,...support,workshop.archivePath,peer.archivePath],nativeUnitImage,1024);
			assert.equal(result.pin,pin);assert.deepEqual(result.pairs.map(v=>v.order),workerOrders);
			for(const pair of result.pairs)
{for(const pass of ["first","second"])
{checkWorkerPair(old,pass,pair);
				const actual=p.passes[pass].pairs.find(v=>v.route===route&&v.order.join("-")===pair.order.join("-"));assert.deepEqual(actual.trial.relocated,pair.trial.relocated);}
				pairs.push(pair);}
			console.log("Verified",h,route,"and Peer in both link orders after moving the application");
}
}finally
{await rm(scratch,{recursive: true});}
	return p;
});
const result={scope: "independent-paired-host-workers",host: h,product: current.product,producer: sha256(canonicalJson(current)),image: nativeUnitImage,compiler,hosted,pairs};
await checkPairedWorkerInstall(h,current,result);
if(repair)await writeFile(extra[2],canonicalJson(current),{flag: "wx"});const bytes=canonicalJson(result);await writeFile(out,bytes,{flag: "wx"});console.log(h,mode,sha256(bytes));
