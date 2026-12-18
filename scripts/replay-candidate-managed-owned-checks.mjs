/** @file Replay two original sets of install observations against the four shared managed release archives. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {copyFile,mkdir,mkdtemp,readFile,readdir,rename,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {dirname,join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {ownedCheckedRecordHostedLanes} from "../tests/helpers/owned-checked-record-hosted-contracts.mjs";
import {replayOwnedCheckedRecordHostedOutput} from "../tests/helpers/owned-checked-record-hosted-output.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {fetchManagedOwnedOrigin,managedOwnedCounts,managedOwnedRoutes as routes,managedOwnedVerifier,repairedManagedOwnedVerifier} from "./lib/candidate-managed-owned-origin.mjs";
import {checkManagedOwnedPass,managedOwnedSelections} from "./lib/candidate-managed-owned-pass.mjs";
import {ownedInstalledShapes} from "./lib/candidate-owned-installed-shapes.mjs";
import {ownedMavenSites} from "./lib/candidate-owned-maven-sites.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {managedOwnerRoots} from "./lib/repaired-managed-owner-builds.mjs";
import {assertCompileSteps} from "./lib/owned-clean-build-comparison.mjs";
import {verifyManagedCandidateRoutes} from "./lib/owned-candidate-replay.mjs";

const args=process.argv.slice(2),repair=args[0]==="--repair";if(repair)args.shift();
const candidate=repair?"f3376a057d6bef9e0a88ea157d7e21c4245dfcf9":corpusCandidate,verifier=repair?repairedManagedOwnedVerifier:managedOwnedVerifier;
const [group,run,job,file,...other]=args;
assert.ok(Object.hasOwn(managedOwnedCounts,group) && /^\d+$/u.test(run) && /^\d+$/u.test(job) && file && !other.length,
	"Expected: [--repair] <php|jvm|dotnet> <run> <job> <new receipt path>");
const origin=fetchManagedOwnedOrigin(group,{run: Number(run),job: Number(job)},repair),lane=ownedCheckedRecordHostedLanes[group];
const hash=obj=>sha256(canonicalJson(obj)), json=async p=>{const b=await readFile(p),o=JSON.parse(b);assert.equal(b.toString(),canonicalJson(o));return o;};
const output=resolve(file), lookup=p=>execFileSync("git",["show",candidate+":"+p]);
const selections=await managedOwnedSelections(group,lookup);
const compact=await withBoundedCandidateArchive(origin.uploads.observations,null,32,async meta=>{
	assert.deepEqual((await readdir(meta)).sort(),["comparison.json","first","second"]);
	const c=await json(join(meta,"comparison.json"));assert.equal(hash(c),origin.comparison);
	assert.deepEqual([c.schemaVersion,c.verifier,c.candidate,c.group],[1,verifier,candidate,group]);
	assert.deepEqual(c.builds.map(hash),origin.builds);assert.deepEqual(c.builds[0],c.builds[1]);
	if(repair)
{assert.deepEqual(c.captures.map(hash),origin.captures);managedOwnerRoots(group,c.builds,c.captures);}
	const work=await mkdtemp(join(tmpdir(),"managed-owned-checks-"));
	try
{
		const root=join(work,lane.packaging),ci=join(work,lane.ci);await mkdir(ci,{recursive: true});
		for(const route of routes)
{
			const h=join(root,lane.evidence,route,"handoff");await mkdir(dirname(h),{recursive: true});
			// Keep one authenticated handoff per route, without copying or expanding it twice.
			await withBoundedCandidateArchive(origin.uploads[route],null,96,dir=>rename(dir,h));
}
		const observations=[],shapeInputs=[];
		for(const [i,pass] of ["first","second"].entries())
{
			const dir=join(meta,pass),files=["packages.json","run.tap","toolchain.log","replay.json",...routes.map(r=>r+"-receipt.json")];
			assert.deepEqual((await readdir(dir)).sort(),files.sort());
			for(const [from,to] of [["packages.json",join(root,lane.report)],["run.tap",join(ci,"acceptance.log")],["toolchain.log",join(ci,"toolchain.log")]])
				await copyFile(join(dir,from),to);
			const observed=await replayOwnedCheckedRecordHostedOutput(group,work,candidate,lookup);
			assertCompileSteps(group,await readFile(join(dir,"run.tap")),observed.acceptanceLogSha256);
			assert.deepEqual(observed,await json(join(dir,"replay.json")));
			await verifyManagedCandidateRoutes(group,root,lane.report,observed.routes);
			checkManagedOwnedPass(group,observed.routes,c.builds[i],
				await Promise.all(observed.routes.map(r=>json(join(root,r.path,"package-set-receipt.json")))),
				await Promise.all(routes.map(r=>json(join(dir,r+"-receipt.json")))),selections);
			observations.push(observed);
			shapeInputs.push({raw: await readFile(join(root,lane.report)),observed});
}
		assert.deepEqual(observations[0].routes,observations[1].routes);
		const uploads=Object.fromEntries(Object.entries(origin.uploads).map(([k,a])=>[k,{id: a.id,bytes: a.size_in_bytes,digest: a.digest}]));
		return {
			schemaVersion: 1
			, scope: repair?"repaired-managed-owned-checked-records":"managed-owned-checked-records"
			, candidate
			, verifier
			, group
			, hosted: {...origin.hosted,uploads}
			, log: origin.log
			, comparison: origin.comparison
			, builds: origin.builds
			, ...repair?{captures: c.captures}:{}
			, routes: c.builds[0]
			, observations
			, sites: group==="jvm"?await ownedMavenSites(candidate,root,shapeInputs,lookup):await ownedInstalledShapes(group,candidate,root,shapeInputs,lookup)};
} finally
{await rm(work,{recursive: true});}
});
const bytes=canonicalJson(compact);await writeFile(output,bytes,{flag: "wx"});console.log("Verified both "+group+" installed trials: "+sha256(bytes));
