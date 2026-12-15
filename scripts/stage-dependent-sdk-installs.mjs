/** @file Re-open either original Fin upload and keep only authenticated SDK handoffs for the stock consumers. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {cp,mkdir,mkdtemp,readFile,readdir,rename,rm,writeFile} from "node:fs/promises";
import {dirname,join,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {singleSuccessorUpload} from "./lib/successor-one-upload.mjs";
import {inspectLiveRoute,liveTest} from "./lib/successor-dependent-sdks.mjs";
import {liveSdkLane,replayLiveSdks} from "./lib/successor-dependent-sdk-replay.mjs";
import {dependentSdkControl,checkDependentBuilds} from "./lib/repaired-dependent-builds.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
const [mode,dest,saved,...rest]=process.argv.slice(2);assert.ok(["--repair","--control"].includes(mode)&&dest&&!rest.length);
const repair=mode==="--repair",old=await dependentSdkControl(),repo=fileURLToPath(new URL("..",import.meta.url));
const lane=repair?{...liveSdkLane
	, workflow: "repaired-native-signatures.yml"
	, tag: "repaired-dependent-sdks"
	, artifactPrefix: "repaired-"
	, artifactProduct: workshopPackageProduct
	, run: 49058870287
	, job: 150905452869
	, verifier: "38d8fba3577b5751e73add3c679b0190a0c4edfc"
	, title: "Installed live dependent Fin signatures"
	, setup: ["Check out verifier","Check out immutable product","Match the public callers and install the pinned toolchains"]
	, execution: "Build and install dependent Fin twice on both author routes"
	, uploadStep: "Retain the dependent signatures and exact SDKs"}:liveSdkLane;
const sum=v=>sha256(canonicalJson(v)),git=(rev,p)=>execFileSync("git",["-C",repo,"show",rev+":"+p]);
const {a,events,log,job}=singleSuccessorUpload(lane),step=n=>job.steps.find(s=>s.name===n).number;
assert.ok(lane.setup.every(n=>step(n)<step(lane.execution))&&step(lane.execution)<step(lane.uploadStep));
const hosted={run: lane.run,job: job.id,attempt: 1,upload: a.id,bytes: a.size_in_bytes,digest: a.digest,log: sha256(log)};
if(!repair)assert.deepEqual(hosted,old.hosted);
/**
 * Replay both repaired dependent SDK author routes.
 *
 * @param root - Root directory for this isolated replay.
 */
async function replayRepair(root)
{
	const routes=["ordinary","reviewed"],rows=[],captures=[],taps={},order=[];
	assert.deepEqual((await readdir(root)).sort(),["comparison.json",...routes.flatMap(r=>[r,r+"-builds",r+".tap"])]);
	assert.equal(sha256(git(workshopPackageProduct,"tests/managed-dependent-fin.test.mjs")),liveTest);
	for(const route of routes)
	{
		const dir=join(root,route),observed=await inspectLiveRoute(dir,route),cap=dir+"-builds";rows.push(...observed);
		assert.deepEqual((await readdir(cap)).sort(),["0.json","1.json"]);const builds=[];
		for(const i of [0,1])
		{
			const b=await readFile(join(cap,i+".json")),v=JSON.parse(b);assert.equal(b.toString(),canonicalJson(v));
			assert.equal(v.config,sha256(await readFile(join(dir,"build-"+i,"lean-bridge.exports.json"))));
			assert.equal(v.review,route==="reviewed"?sha256(await readFile(join(dir,"build-"+i,"api.binding-ir.json"))):null);builds.push(v);
		}
		captures.push({route,builds});taps[route]=sha256(await readFile(dir+".tap"));
		order.push("Dependent SDK "+route+" started "+liveTest,"Dependent SDK "+route+" verified "+sum(observed));
	}
	const product=workshopPackageProduct,body={product,harness: product,verifier: lane.verifier,test: liveTest,taps,rows,captures,captureHash: checkDependentBuilds(captures,rows,old)};
	const raw=await readFile(join(root,"comparison.json"));assert.equal(raw.toString(),canonicalJson(body));order.push("Dependent SDK paired "+sha256(raw));
	assert.deepEqual(events.filter(s=>/^Dependent SDK (?:ordinary |reviewed |paired )/u.test(s)),order);
	return {...body,hosted,comparison: sha256(raw)};
}
const out=resolve(dest),temp=await mkdtemp(join(dirname(out),".dependent-stage-"));
try
{
	await withBoundedCandidateArchive(a,saved&&resolve(saved),lane.maxMiB,async root=>{
		let cert;if(repair)cert=await replayRepair(root);else
{
			cert={scope: old.scope,hosted,...await replayLiveSdks(root,events,lane.verifier,git)};assert.deepEqual(cert,old);
}
		for(const route of ["ordinary","reviewed"])
{await mkdir(join(temp,route));await cp(join(root,route,"handoff"),join(temp,route,"handoff"),{recursive: true,errorOnExist: true,force: false});}
		await writeFile(join(temp,"producer.json"),canonicalJson(cert),{flag: "wx"});
	});await mkdir(out);await rename(temp,out);
}finally
{await rm(temp,{recursive: true,force: true});}
console.log("Dependent Fin handoffs staged from",lane.run,"upload",a.id);
