/** @file Reconcile original sourced host SDKs, their byte-identical second builds and both physically relocated native callers. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {nativeArtifactPaths} from "../../src/build/native-artifacts.mjs";
import {canonicalJson} from "../../src/capsule/node.mjs";
import {gaugePositions,inspectGauge} from "./successor-native-host-fields.mjs";
import {workerHash,workerPositions,inspectWorker,workerRoutes,workerOrders} from "./successor-native-worker-sdk.mjs";
import {nestedProduct as product} from "./successor-native-nested.mjs";
import {nestedSdkLane} from "./successor-native-nested-upload.mjs";
import {originalGaugeSdk,checkGaugeRebuild} from "./repaired-gauge-builds.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
import {checkWorkerRebuild,checkWorkerPair,originalNativeWorker} from "./repaired-native-worker-builds.mjs";
import {repairedNativeHostVerifier} from "./repaired-native-host-verifier.mjs";

const submissions={
	"host-fields": ["c0c4249fc6097cb01cc5b1e6bc9887e3382574c0",48921760126,150462419815]
	, "host-worker-c": ["3123a4a6e2c11b0ef2ef616ba81635814f12e7df",48922121983,150463619327]
	, "host-worker-cpp": ["3123a4a6e2c11b0ef2ef616ba81635814f12e7df",48922425846,150464637161]
};
export const hostLanes=Object.fromEntries(Object.entries(submissions).map(([name,[verifier,run,job]])=>[name,{...nestedSdkLane,verifier,run,job,only: "native-"+name,tag: "unified-"+name,title: name+" – stock pkg-config and CMake"}]));
const json=async path=>{const bytes=await readFile(path),v=JSON.parse(bytes);assert.equal(bytes.toString(),canonicalJson(v));return v;};
/**
 * Read all files under both build roots; never rely solely on the posted summary or a successful exit.
 *
 * @param root - Authenticated original archive, already unpacked.
 * @param name - Pinned worker or record suite.
 * @param events - Original job log lines without Actions timestamps.
 * @param repair - Use the repaired producer and verification records instead of the original control.
 */
export async function replayNativeHost(root,name,events,repair=false)
{
	const field=name==="host-fields",h=name.slice("host-worker-".length),label=field?"Gauge SDK":"Worker SDK",passes={},order=[],inventory=["comparison.json"];
	assert.ok(Object.hasOwn(hostLanes,name));const verifier=repair?repairedNativeHostVerifier:hostLanes[name].verifier;
	for(const pass of ["first","second"])
	{
		const builds=[],pairs=[];passes[pass]=field?builds:{builds,pairs};
		for(const owner of field?["c","cpp"]:[h])for(const route of field?["ordinary","reviewed"]:workerRoutes)
		{
			const sub=field?join(owner,route):route,rel=join(pass,sub),dir=join(root,rel),blobs=join(root,"first",sub,"handoff");
			const paths=["binding-ir.json","host-export-evidence.json","handoff/package-set-receipt.json","handoff/package-set-receipt.json.sha256"];
			const observation=field?"trial.json":"author.json",auth=await json(join(dir,observation));paths.push(observation);
			const result=await (field?inspectGauge:inspectWorker)(dir,owner,route,blobs);
			const entry=field?{root: auth.root,row: result.row,selected: result.selected,trial: auth.trial}:{root: auth.root,facts: result.facts};
			if(pass==="first")paths.push(join("handoff",(field?result.row:result.facts).archive.path));
			inventory.push(...paths.map(s=>join(rel,s)));builds.push(entry);
			const prefix=[label,pass,...field?[owner]:[],route].join(" ");order.push(prefix+" started "+entry.root,prefix+(field?" verified ":" built ")+workerHash(entry));
		}
		if(!field)for(const route of ["ordinary","reviewed"])for(const names of workerOrders)
		{
			const linkOrder=names.join("-"),path=join(pass,route,linkOrder+".json"),pair=await json(join(root,path));
			pairs.push(pair);inventory.push(path);order.push([label,pass,route,linkOrder,"verified",workerHash(pair)].join(" "));
		}
	}
	assert.deepEqual(await nativeArtifactPaths(root),inventory.sort());
	const retained=await json(join(root,"comparison.json"));
	if(repair&&field)
	{
		const old=await originalGaugeSdk(),roots=new Set();assert.equal(retained.builds.length,8);
		let i=0;for(const pass of ["first","second"])for(const entry of passes[pass])checkGaugeRebuild(old,pass,entry,retained.builds[i++],roots);
		assert.equal(roots.size,24);
	}
	if(repair&&!field)
	{
		const old=await originalNativeWorker(h),roots=new Set();assert.equal(retained.captures.length,6);let i=0;
		for(const pass of ["first","second"])
		{
			for(const b of passes[pass].builds)checkWorkerRebuild(old,pass,b,retained.captures[i++],roots);
			for(const pair of passes[pass].pairs)checkWorkerPair(old,pass,pair);
		}assert.equal(roots.size,18);
	}
	const result={product: repair?workshopPackageProduct:product,verifier,...field?{}:{host: h},passes,...repair?(field?{builds: retained.builds}:{captures: retained.captures}):{}};assert.deepEqual(retained,result);
	const comparison=workerHash(result);order.push(label+" paired "+comparison);assert.deepEqual(events.filter(l=>l.startsWith(label+" ")),order);
	return {...result,comparison,positions: field?gaugePositions(passes):workerPositions(passes,h)};
}
/**
 * Verify the compact durable receipt again when populating the ledger.
 *
 * @param r - First-attempt hosted evidence and checked public observations.
 * @param name - Required suite, chosen by the ledger.
 */
export function verifiedNativeHost(r,name)
{
	const {verifier,run,job,maxMiB}=hostLanes[name],field=name==="host-fields",h=name.slice("host-worker-".length),{hosted,passes}=r;
	assert.deepEqual([r.scope,r.product,r.verifier,hosted.run,hosted.job,hosted.attempt],["successor-installed-"+name,product,verifier,run,job,1]);
	assert.match(hosted.digest,/^sha256:[a-f0-9]{64}$/u);assert.match(hosted.log,/^[a-f0-9]{64}$/u);
	assert.ok(Number.isSafeInteger(hosted.upload)&&hosted.upload>0&&Number.isSafeInteger(hosted.bytes)&&hosted.bytes>0&&hosted.bytes<=maxMiB*1024**2);
	if(!field)assert.equal(r.host,h);
	assert.equal(r.comparison,workerHash({product,verifier,...field?{}:{host: h},passes}));
	const ids=field?gaugePositions(passes):workerPositions(passes,h);assert.deepEqual(r.positions,ids);return ids;
}
