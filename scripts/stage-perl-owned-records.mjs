/** @file Authenticate a complete original job, then export only the exact CPAN archives and public callers. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {constants} from "node:fs";
import {copyFile,link,mkdir,readFile,readdir,realpath,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../src/release/package-set-receipt.mjs";
import {archiveDigest} from "./lib/candidate-oracle-handoff.mjs";
import {checkUploadEvent,singleAttemptJob} from "./lib/candidate-actions-upload.mjs";
import {checkInstalledSuiteOrigin} from "./lib/candidate-installed-origin.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {corpusApi} from "./lib/candidate-corpus-upload.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {inspectOwnedSites,nativePerlCallerHash} from "./lib/candidate-owned-native-perl-sites.mjs";
import {inspectPerlOwnerTrial,perlOwnerInputs,perlOwnerReference,sharePerlOwnerRuntime} from "./lib/repaired-perl-owned-records.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {ownedCheckedRecordHostedLanes} from "../tests/helpers/owned-checked-record-hosted-contracts.mjs";
import {replayOwnedCheckedRecordHostedOutput} from "../tests/helpers/owned-checked-record-hosted-output.mjs";
import {perlAbis} from "./lib/native-perl-candidate.mjs";
const [checkout,dest,selection,...extra]=process.argv.slice(2),control=selection==="--control";assert.ok(checkout&&dest&&[ "--control","first","second"].includes(selection)&&!extra.length);
const product=control?corpusCandidate:workshopPackageProduct,cwd=await realpath(checkout),out=resolve(dest),git=(...a)=>execFileSync("git",a,{cwd}),read=p=>git("show",product+":"+p);
assert.equal(git("rev-parse","HEAD").toString().trim(),product);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);
const api=p=>JSON.parse(corpusApi(p)),hash=o=>sha256(canonicalJson(o));
const old=await perlOwnerReference(),raw=await readFile(new URL("../docs/evidence/candidate-226b7fe8/owned-perl-pair-first.json",import.meta.url));
assert.equal(sha256(raw),"32c170ad865b0c59b81cf57b4ab816a29db87208f5e8d3f3b87252ef1feaccf2");
const {hosted,producer}=JSON.parse(raw),lane=ownedCheckedRecordHostedLanes.perl,verifier="a85308b1d966261004fea0ede8efbef6db8c305d";
const origins={first: [49051674374,150881966906],second: [49052147882,150883492474]};
const run=api("runs/"+(control?hosted.runId:origins[selection][0])),job=control?api("jobs/"+hosted.job.id):singleAttemptJob(api,run);
let a;if(control)
{
	a=api("artifacts/"+hosted.artifact.id);assert.deepEqual([run.head_sha,job.run_id,job.head_sha,job.run_attempt,job.name,job.conclusion,a.expired,a.workflow_run.id,a.workflow_run.head_sha],
		[product,run.id,product,1,hosted.job.name,"success",false,run.id,product]);
	assert.deepEqual([a.name,a.size_in_bytes,a.digest],[hosted.artifact.name,hosted.artifact.bytes,hosted.artifact.apiDigest]);assert.equal(run.path,lane.workflow);
}else
{
	const listing=api("runs/"+run.id+"/artifacts?per_page=100");assert.deepEqual([listing.total_count,listing.artifacts.length],[1,1]);
	const [listed]=listing.artifacts;a=api("artifacts/"+listed.id);for(const k of ["id","name","size_in_bytes","digest","workflow_run"])assert.deepEqual(a[k],listed[k]);
	const setup=[
		"Check out the verifier and original caller controls"
		, "Check out the immutable product without verifier evidence"
		, "Check caller inputs and install the pinned Lean toolchain"

		, "Verify or build both Perl versions with and without threads"
		, "Build and execute the original four Perl public callers"];
	const execution="Authenticate original reports and both CPAN distributions",uploadStep="Retain this independent CPAN ownership trial",suite="perl-owned-"+selection;
	checkInstalledSuiteOrigin({
		verifier
		, host: "perl"
		, only: suite
		, artifactPrefix: ""
		, artifactProduct: product
		, tag: "repaired-perl-owned-"+selection
		, run: origins[selection][0]
		, job: origins[selection][1]
		, workflow: "repaired-perl-ownership.yml"
		, title: "Build and install four CPAN owned record APIs"
		, setup
		, execution
		, uploadStep
		, requireSuccess: true
		, maxMiB: 100},suite,run,job,a);
	assert.deepEqual([a.workflow_run.head_branch,a.workflow_run.repository_id,a.workflow_run.head_repository_id],[run.head_branch,run.repository.id,run.repository.id]);
	const order=[...setup,execution,uploadStep].map(n=>job.steps.find(s=>s.name===n).number);assert.ok(order.every((n,i)=>!i||n>order[i-1]));
}assert.equal(job.runner_group_name,"GitHub Actions");
const log=corpusApi("jobs/"+job.id+"/logs"),events=log.toString().split(/\r?\n/u).map(l=>l.slice(l.indexOf("Z ")+2));checkUploadEvent(events,a);
/**
 * Stage the authenticated CPAN packages and public ownership sites for independent installation.
 *
 * @param original - Original producer or client evidence.
 * @param sites - Public call sites exercised by the client.
 * @param read - Read retained evidence by name.
 * @param product - Immutable product revision under test.
 * @param out - Destination for the verified release packages.
 * @param pin - Required digest of the original evidence.
 */
async function stagePerlOwnerPackages(original,sites,read,product,out,pin)
{
	const dir=join(original,lane.packaging),report=JSON.parse(await readFile(join(dir,"report.json"))),rows={};
	await mkdir(out);let shared;
	for(const [i,row] of sites.rows.entries())
	{
		const {route}=row,full=route.endsWith("-full"),source=read("tests/fixtures/structured-types/owned-checked-record-"+(full?"installed":"result-only")+".pl");
		assert.equal(sha256(source),nativePerlCallerHash("perl",full));const folder=join(out,route),handoff=join(dir,"evidence",route,"handoff");
		await mkdir(join(folder,"archives"),{recursive: true});await writeFile(join(folder,"consumer.pl"),source,{flag: "wx"});
		const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,"package-set-receipt.json")});assert.equal(result.receiptSha256,row.receipt);
		for(const p of receipt.packages)
		{
			assert.equal(p.artifacts.length,1);const [art]=p.artifacts;assert.equal(art.path,"archives/"+p.name+"-"+p.version+".tar.gz");
			const target=join(folder,art.path);
			if(p.role==="runtime"&&shared)
			{assert.deepEqual(art,shared.art);await link(shared.target,target);}
			else
			{await copyFile(join(handoff,art.path),target,constants.COPYFILE_EXCL|constants.COPYFILE_FICLONE);if(p.role==="runtime")shared={art,target};}
			assert.equal(await archiveDigest(target),art.sha256);
		}
		const observations={};for(const entry of report.reports[i].observations)
		{
			const abi=perlAbis.find(k=>entry.perl.endsWith("/"+k+"/bin/perl"));assert.ok(abi);
			const k=abi+"/"+entry.mode;assert.ok(!Object.hasOwn(observations,k));observations[k]=entry.observed;
		}
		assert.equal(Object.keys(observations).length,8);
		rows[route]={product,route,pin,packages: receipt.packages,receipt: row.receipt,caller: sha256(source),observations,images: row.clients.perl.xs.images};
		await writeFile(join(folder,"source.json"),canonicalJson(rows[route]),{flag: "wx"});
	}
	return Object.fromEntries(Object.entries(rows).map(([k,v])=>[k,hash(v)]));
}
await withBoundedCandidateArchive(a,null,control?256:100,async root=>{
	const pin={run: run.id,job: job.id,upload: a.id,digest: a.digest,log: sha256(log)},original=control?root:join(root,"original");let sites,comparison;
	if(control)
{
		const checked=await replayOwnedCheckedRecordHostedOutput("perl",root,product,read);assert.deepEqual(checked,producer);
		sites=await inspectOwnedSites("perl",join(root,lane.packaging),product,checked.reportSha256,checked.routes,read);assert.deepEqual(sites,old.sites);
}else
{
		assert.deepEqual((await readdir(root)).sort(),["captures","comparison.json","original"]);
		const bytes=await readFile(join(root,"comparison.json")),c=JSON.parse(bytes),routes=old.sites.rows.map(r=>r.route);
		assert.equal(canonicalJson(c),bytes.toString());assert.deepEqual((await readdir(join(root,"captures"))).sort(),routes.map(r=>r+".json"));
		assert.deepEqual([c.schemaVersion,c.product,c.verifier,c.pass,c.inputs],[1,product,verifier,selection,perlOwnerInputs(read)]);
		const captures=[];for(const r of routes)
{const b=await readFile(join(root,"captures",r+".json")),v=JSON.parse(b);assert.equal(b.toString(),canonicalJson(v));captures.push(v);}
		assert.deepEqual(c.captures,captures);assert.deepEqual(c.authors,Object.fromEntries(captures.map(v=>[v.route,{tree: v.tree,config: v.config,review: v.review}])));
		await sharePerlOwnerRuntime(join(original,lane.packaging),true);
		const result=await inspectPerlOwnerTrial(original,captures,read);assert.deepEqual(result,{sites: c.sites,producer: c.producer});sites=c.sites;
		const markers=captures.map(v=>selection+"/"+v.route+" Perl compiler "+hash(v));markers.push(selection+" original Perl ownership build and calls "+hash(c));
		assert.deepEqual(events.filter(e=>e.startsWith(selection+"/")||e.startsWith(selection+" original Perl ownership build and calls ")),markers);
		comparison={...c,hosted: {...pin,attempt: 1,conclusion: job.conclusion,bytes: a.size_in_bytes,runner: job.runner_name},comparison: hash(c)};
}
	const rows=await stagePerlOwnerPackages(original,sites,read,product,out,pin);
	await writeFile(join(out,"stage.json"),canonicalJson({product,pin,rows}),{flag: "wx"});
	if(comparison)await writeFile(join(out,"trial.json"),canonicalJson(comparison),{flag: "wx"});
});console.log("Staged exact CPAN distributions on four routes:",selection);
