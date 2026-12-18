/** @file Authenticate both repaired archive uploads, then replay their full producer records against actual bytes. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {constants} from "node:fs";
import {cp,link,mkdir,mkdtemp,readFile,readdir,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../src/release/package-set-receipt.mjs";
import {workshopPackageProduct as product} from "./lib/workshop-package-repair.mjs";
import {fetchCandidateTrialOrigin} from "./lib/candidate-trial-origin.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {portablePacketInputs,portablePacketPins,portablePacketRoutes as routes} from "./lib/candidate-portable-packet-inputs.mjs";
import {packetArtifacts,packetControl} from "./lib/candidate-portable-packet-replay.mjs";
import {nativeArtifactPaths} from "../src/build/native-artifacts.mjs";
const [checkout,suite,verifier,run,job,destination,...rest]=process.argv.slice(2);assert.ok(destination&&!rest.length&&Object.hasOwn(portablePacketPins,suite));
assert.match(verifier,/^[a-f0-9]{40}$/u);const ids={run: Number(run),job: Number(job)},hash=v=>sha256(canonicalJson(v));
const spec={
	verifier
	, workflow: "repaired-portable-packets.yml"
	, tag: "ci/vo1224-repaired-packet-"+suite+"/"
	, title: "Build and install exact portable packet members"
	, groups: routes
	, steps: [
		"Check out the verifier"
		, "Check out the immutable candidate"
		, "Check the exact inputs and install pinned Lean and Rust"
		, "Select pinned downstream tools"
		, "Prepare the locked Python support wheel"
		, "Run both clean builds and all relocated portable callers"
		, ...routes.map(r=>"Retain "+r+" portable packages and both original installations")]
	, batches: {[suite]: {start: "clean portable-packet-"+suite+" build and installed packet callers",finish: "Verified portable-packet-"+suite+" packet routes: "}}
	, uploads: Object.fromEntries(routes.map(r=>[r,["repaired-"+suite+"-packet-"+r+"-"+product+"-",220]]))};
const origin=fetchCandidateTrialOrigin(spec,ids),out=resolve(destination),inputs=await portablePacketInputs(await realpath(checkout),suite,product);
const controls=await mkdtemp(join(tmpdir(),"lb-packet-control-")),uploads={},records={};await mkdir(out);
try
{
	for(const route of routes)
	{
		const a=origin.uploads[route],dir=join(out,route),small=join(controls,route);uploads[route]={upload: a.id,bytes: a.size_in_bytes,digest: a.digest};
		await withBoundedCandidateArchive(a,null,220,async src=>{
			const rfile="package-set-receipt.json",first=join(src,"handoff"),second=join(src,"second-handoff");
			const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(first,rfile)}),arts=receipt.packages.map(p=>{assert.equal(p.artifacts.length,1);return p.artifacts[0].path;});
			assert.deepEqual((await nativeArtifactPaths(first)).sort(),[...arts,rfile,rfile+".sha256"].sort());
			assert.deepEqual((await nativeArtifactPaths(second)).sort(),[rfile,rfile+".sha256"]);assert.equal(sha256(await readFile(join(second,rfile))),result.receiptSha256);
			assert.deepEqual(await readFile(join(second,rfile+".sha256")),await readFile(join(first,rfile+".sha256")));
			await cp(src,dir,{recursive: true,force: false,errorOnExist: true,mode: constants.COPYFILE_FICLONE});await mkdir(small);
			for(const f of await readdir(src))if(!["handoff","second-handoff"].includes(f))
				await cp(join(src,f),join(small,f),{recursive: true,force: false,errorOnExist: true,mode: constants.COPYFILE_FICLONE});
			await mkdir(join(dir,"second-handoff/archives"));for(const path of arts)await link(join(dir,"handoff",path),join(dir,"second-handoff",path));
		});
	}
	const state=await packetControl(controls,suite,inputs,verifier,product);
	execFileSync(process.execPath,[fileURLToPath(new URL("./check-repaired-portable-packet-handoffs.mjs",import.meta.url)),out,suite,verifier],{stdio: "inherit"});
	for(const route of routes)
	{
		const dir=join(out,route);records[route]={};
		for(const [i,pass] of ["first","second"].entries())
		{
			const d=join(dir,i?"second-handoff":"handoff"),v=await packetArtifacts(d,suite,route,pass,state,inputs);
			assert.equal(v.proof.semantic,origin.builds[suite][route][i]);records[route][pass]={trial: v.trial,packages: v.packages};
		}
		assert.deepEqual(records[route].first.packages,records[route].second.packages);
		const release=records[route].first.trial.release;
		await writeFile(join(dir,"origin.json"),canonicalJson({product,suite,route,...ids,log: origin.log,upload: uploads[route],release}),{flag: "wx"});
	}
	const comparison=hash(Object.fromEntries(routes.map(r=>[r,hash(state.groups[r])])));assert.equal(comparison,origin.comparison[suite]);
	await writeFile(join(out,"producer.json"),canonicalJson({product,suite,verifier,hosted: {...origin.hosted,uploads},log: origin.log,fields: inputs.sites,groups: state.groups,records,comparison}),{flag: "wx"});
}finally
{await rm(controls,{recursive: true});}
