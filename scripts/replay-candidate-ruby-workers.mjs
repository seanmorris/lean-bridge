/** @file Authenticate the hosted Ruby trials, then independently call both reinstalled gem pairs. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {constants} from "node:fs";
import {copyFile,link,lstat,mkdir,mkdtemp,readFile,readdir,rm,statfs,unlink,writeFile} from "node:fs/promises";
import {basename,join,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {fetchCandidateTrialOrigin} from "./lib/candidate-trial-origin.mjs";
import {downloadOwnedCandidateZip} from "./lib/owned-candidate-replay.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {callbackSubtypeHostedDigest} from "../tests/helpers/callback-subtype-hosted-archive.mjs";
import {publicRubyFixture,runRubyWorkerClient} from "./lib/candidate-ruby-worker-client.mjs";
import {readRubyWorkerPackage,rubyWorkerRoutes} from "./lib/candidate-ruby-worker-evidence.mjs";
import {rubyWorkerSites} from "./lib/candidate-ruby-worker-sites.mjs";
import {replayRubyWorkerTrials,rubyWorkerIds,rubyWorkerSpec} from "./lib/candidate-ruby-worker-trials.mjs";
import {repairedRubyWorkerSpec} from "./lib/repaired-ruby-worker-origin.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {namedRubyWorkerClient} from "./lib/repaired-ruby-worker-client.mjs";
import {repairedRubyWorkerPositions} from "./lib/repaired-ruby-worker-installs.mjs";

const args=process.argv.slice(2),repair=args[0]==="--repair",control=args[0]==="--rehearse-repair";
if(repair||control)args.shift();
const ids=repair?{run: Number(args.shift()),job: Number(args.shift())}:rubyWorkerIds,spec=repair?repairedRubyWorkerSpec:rubyWorkerSpec,product=repair?workshopPackageProduct:corpusCandidate;
if(repair)assert.ok(Object.values(ids).every(n=>Number.isSafeInteger(n)&&n>0));
const [cachePath,outPath,...extra]=args;
assert.ok(cachePath && outPath && !extra.length,"Expected: <dedicated original ZIP cache> <new receipt path>");
const cache=resolve(cachePath),out=resolve(outPath),root=fileURLToPath(new URL("../",import.meta.url));
const origin=fetchCandidateTrialOrigin(spec,ids);
for(const a of Object.values(origin.uploads))assert.deepEqual([a.workflow_run.head_branch,a.workflow_run.repository_id],[spec.tag+spec.verifier,a.workflow_run.head_repository_id]);
await mkdir(cache,{recursive: true});
const work=await mkdtemp(join(cache,"ruby-pair-")),releases={},witness={},files={},uploads={};
// Keep the small compressed originals between replays. Only private working copies are disposed.
const available=async()=>{const s=await statfs(cache);return s.bsize*s.bavail;};
const open=async(key,inspect)=>{
	const a=origin.uploads[key],file=join(cache,a.id+".zip");
	try
	{
		const s=await lstat(file);assert.ok(s.isFile() && s.size===a.size_in_bytes,"Invalid or truncated cached upload");
	}
	catch(e)
	{
		if(e.code!=="ENOENT") throw e;assert.ok(await available()>a.size_in_bytes+96*2**20,"Insufficient cache space");
		console.log("Receiving original "+key+" ZIP "+a.id);
		const partial=join(work,a.id+".download");
		await downloadOwnedCandidateZip(a,partial);
		assert.equal("sha256:"+await callbackSubtypeHostedDigest(partial),a.digest);
		await link(partial,file);await unlink(partial);
	}
	uploads[key]={id: a.id,bytes: a.size_in_bytes,digest: a.digest};
	return withBoundedCandidateArchive(a,file,rubyWorkerSpec.uploads[key][1],inspect);
};
try
{
	for(const route of rubyWorkerRoutes)
	{
		await open(route,async dir=>{
			assert.deepEqual((await readdir(dir)).sort(),["archives","binding-ir.json","host-export-evidence.json","package-set-receipt.json","package-set-receipt.json.sha256"]);
			const r=await readRubyWorkerPackage(dir,route);releases[route]=r;
			assert.deepEqual(await readdir(join(dir,"archives")),[basename(r.archive.path)]);
			if(route!=="peer") witness[route]=rubyWorkerSites(JSON.parse(await readFile(join(dir,"binding-ir.json"))));
			assert.ok(await available()>r.archive.bytes+64*2**20,"Insufficient cache space for a gem");
			const target=join(work,route);await mkdir(target);
			files[route]={archive: r.archive,path: join(target,basename(r.archive.path))};
			await copyFile(join(dir,r.archive.path),files[route].path,constants.COPYFILE_EXCL);
		});
	}
	assert.deepEqual(witness.ordinary,witness.reviewed);
	const read=p=>execFileSync("git",["show",product+":"+p],{cwd: root});
	const evidence=await open("observations",dir=>replayRubyWorkerTrials(dir,origin,releases,read,repair?{product,verifier: spec.verifier}:{}));
	const client=await readFile(join(root,publicRubyFixture)),publicCalls={},named={};
	assert.equal(sha256(client),"7dd9bec58067fffd76a21951ca5f3914c1e5bed7bc7a2b3faa33b46f08da2245");
	assert.ok(process.env.LEAN_BRIDGE_RUBY?.startsWith("/"),"Use an absolute path to MRI Ruby 3.3.12");
	for(const route of ["ordinary","reviewed"])
	{
		publicCalls[route]=await runRubyWorkerClient(process.env.LEAN_BRIDGE_RUBY,[files[route],files.peer],client);
		if(repair||control)named[route]=await namedRubyWorkerClient(process.env.LEAN_BRIDGE_RUBY,[files[route],files.peer],client,read);
		console.log("Independently exercised "+route+" gem "+files[route].archive.sha256);
	}
	const r={
		schemaVersion: 1
		, scope: repair?"reinstalled-repaired-ruby-workers":control?"historical-named-ruby-worker-control":"installed-ruby-worker-trials"
		, candidate: product
		, verifier: spec.verifier
		, hosted: {...origin.hosted,uploads}
		, log: origin.log
		, comparison: origin.comparison
		, builds: origin.builds
		, releases,witness,publicCalls,evidence,...repair||control?{named}:{}
	};
	if(repair)await repairedRubyWorkerPositions(r);
	const bytes=canonicalJson(r);await writeFile(out,bytes,{flag: "wx"});
	console.log("Qualified both Ruby worker gem pairs: "+sha256(bytes));
}
finally
{await rm(work,{recursive: true});}
