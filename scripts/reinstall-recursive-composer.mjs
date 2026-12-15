/** @file Replay the independent, original weak/strict callers with stock Composer against the exact uploaded ZIP. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../src/release/package-set-receipt.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {checkUploadEvent,singleAttemptJob} from "./lib/candidate-actions-upload.mjs";
import {corpusApi} from "./lib/candidate-corpus-upload.mjs";
import {checkInstalledSuiteOrigin} from "./lib/candidate-installed-origin.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {phpProbeHeaderWitness} from "./lib/candidate-php-recursive-header.mjs";
import {checkRecursiveComposerBuild,composerProgram} from "./lib/candidate-recursive-composer.mjs";
import {originalPhpRecursive,checkRecursiveComposerCaptures} from "./lib/repaired-php-recursive-builds.mjs";
import {reinstallComposer} from "./lib/repaired-composer-install.mjs";
const [kind,out,saved,...extra]=process.argv.slice(2);assert.ok(["control","repaired"].includes(kind)&&out&&!extra.length);
const history=await originalPhpRecursive(),repair=kind==="repaired",product=repair?workshopPackageProduct:corpusCandidate,suite="php-recursive-callables",hash=o=>sha256(canonicalJson(o));
const image=process.env.LEAN_BRIDGE_COMPOSER_REPLAY_IMAGE;assert.equal(image,"sha256:1cff38a0bd745acc90176ba40549ef3523855a60a374a9bbabd6af8ed7fd7df3");
const lane={
	verifier: repair?"a5da8d73c585f6d66f3886fb0fc3656b11a87ef6":history.verifier
	, run: repair?49065976061:history.hosted.run
	, job: repair?150928276005:history.hosted.job
	, host: "php"
	, only: "php-recursive"
	, tag: repair?"repaired-php-recursive":"php-recursive"
	, artifactProduct: product
	, workflow: "candidate-php-recursive.yml"
	, title: "Installed weak and strict PHP recursive and nested alias callbacks"
	, requireSuccess: true
	, maxMiB: 160
	, setup: ["Check out the verifier","Check out the immutable candidate","Install the pinned Lean toolchain and downstream Composer tools","Verify the recursive callback sources and original test selection"]
	, execution: "Build both recursive Composer authors twice and run the original PHP consumers"
	, uploadStep: "Retain original recursive Composer archives and both installed reports"};
const get=p=>JSON.parse(corpusApi(p)),run=get("runs/"+lane.run),job=singleAttemptJob(get,run);
const page=get("runs/"+run.id+"/artifacts?per_page=100");assert.deepEqual([page.total_count,page.artifacts.length],[1,1]);
const a=get("artifacts/"+page.artifacts[0].id);checkInstalledSuiteOrigin(lane,lane.only,run,job,a);
assert.deepEqual([a.id,a.workflow_run.repository_id,a.workflow_run.head_repository_id],[page.artifacts[0].id,run.repository.id,run.repository.id]);
const log=corpusApi("jobs/"+job.id+"/logs"),lines=log.toString().split(/\r?\n/u).filter(s=>/^\d{4}-\d\d-\d\dT[\d:.]+Z /u.test(s)).map(s=>s.slice(s.indexOf("Z ")+2));
checkUploadEvent(lines,a);const hosted={run: run.id,job: job.id,attempt: 1,upload: a.id,bytes: a.size_in_bytes,digest: a.digest};
if(!repair)assert.deepEqual([hosted,sha256(log)],[history.hosted,history.log]);
const git=p=>execFileSync("git",["show",product+":"+p]);for(const [p,id] of Object.entries(history.inputs))assert.equal(sha256(git(p)),id,p);
const weak=git(composerProgram).toString(),strict=weak.replace("strict_types=0","strict_types=1");
const result=await withBoundedCandidateArchive(a,saved&&resolve(saved),lane.maxMiB,async root=>{
	const read=p=>readFile(join(root,p)),raw=await read("comparison.json"),c=JSON.parse(raw),comparison=sha256(raw),installs=[],originals={};
	assert.equal(raw.toString(),canonicalJson(c));assert.deepEqual(c,{candidate: product,verifier: lane.verifier,suite,test: history.test,rows: c.rows,probeHeader: phpProbeHeaderWitness,...repair?{captures: c.captures}:{}});
	const marker=suite+" checked: ";assert.deepEqual(lines.filter(s=>s.startsWith(marker)),[marker+comparison]);
	if(repair)
{checkRecursiveComposerCaptures(c.captures,c.rows);for(const t of c.captures)
{const prefix="Recursive Composer "+t.pass+" author calls ";assert.deepEqual(lines.filter(s=>s.startsWith(prefix)),[prefix+hash(t.builds)]);}}
	else assert.deepEqual([comparison,c.rows],[history.comparison,history.rows]);
	for(const pass of ["first","second"])
{
		const folder=join(root,pass),rows=await checkRecursiveComposerBuild(folder,suite,pass==="first"?null:join(root,"first"));assert.deepEqual(rows,c.rows);
		originals[pass]={report: sha256(await read(pass+"/report.json")),tap: sha256(await read(pass+"/run.tap"))};
}
	if(!repair)assert.deepEqual(originals,history.originals);
	const report=JSON.parse(await read("first/report.json"));
	for(const [i,row] of c.rows.entries())
{
		const h=history.rows[i],route=row.path,dir=join(root,"first",route,"handoff");
		assert.deepEqual([route,row.tree,row.binding,row.facts.sites,row.facts.checks,row.facts.rejections],[h.path,h.tree,h.binding,h.facts.sites,1130,389]);
		const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(dir,"package-set-receipt.json")});const [p]=receipt.packages;
		assert.equal(receipt.packages.length,1);assert.deepEqual([result.receiptSha256,p.artifacts,receipt.source.treeSha256],[row.receipt,[row.archive],row.tree]);
		const request=canonicalJson({path: route,mixed: false}),original=report.reports[i].php;
		const calls=await reinstallComposer({archive: row.archive,facts: {inner: row.facts.manifest,sources: row.facts.sites.modes,request: row.facts.request}},join(dir,row.archive.path),{callers: {weak,strict},request},original);
		installs.push({route,receipt: result.receiptSha256,archive: row.archive,request: sha256(request),sources: row.facts.sites.modes,image,calls});
		console.log("Stock Composer installed and relocated the public recursive caller",kind,route);
}
	return {scope: "stock-recursive-composer",kind,product,hosted,log: sha256(log),comparison,records: c,originals,installs};
});
const bytes=canonicalJson(result);await writeFile(out,bytes,{flag: "wx"});console.log(kind,sha256(bytes));
