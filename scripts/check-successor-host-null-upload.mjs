/** @file Authenticate the two original nullable package uploads and reconcile them against the hosted deployment observations. */
import assert from "node:assert/strict";
import {execFileSync,spawnSync} from "node:child_process";
import {readFile,realpath,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {corpusApi} from "./lib/candidate-corpus-upload.mjs";
import {checkUploadEvent} from "./lib/candidate-actions-upload.mjs";
import {checkSystemsNullRoute} from "./lib/candidate-systems-null-route.mjs";
import {nullableProduct,checkNullableDeployment} from "./lib/successor-host-null.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {namedSystemsNullRust} from "./lib/repaired-systems-null.mjs";
import {comparePortableInstalls} from "./lib/successor-portable-checked-replay.mjs";

const args=process.argv.slice(2),repair=args[0]==="--repair";if(repair)args.shift();
const [checkout,out,...extra]=args,candidate=repair?workshopPackageProduct:nullableProduct;assert.ok(checkout&&out&&!extra.length);
const cwd=await realpath(checkout),git=(...args)=>execFileSync("git",["-C",cwd,...args]);
// Only the candidate's author model and package readers are imported here. Public caller
// and test sources are read directly from the pinned commit, never from the current branch.
assert.equal(git("diff","--no-ext-diff","--exit-code",candidate,"--","src","schema","package.json","package-lock.json","tests/helpers/host-null-fixture.mjs").length,0);
const clean=()=>{assert.equal(git("rev-parse","HEAD").toString().trim(),candidate);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);};if(repair)clean();
const blob=p=>git("show",candidate+":"+p),runId=repair?49008877410:48877917885,verifier=repair?"7e9280dab46cde036904cb0e00609295d7b81f4a":"1cc436d32215258e851b8c27629f4c914f12ab45",repo="seanmorris/lean-bridge";
const tag="ci/vo1224-"+(repair?"repaired":"successor")+"-systems-null/"+verifier,api=p=>JSON.parse(corpusApi(p)),only=xs=>{assert.equal(xs.length,1);return xs[0];};
const run=api("runs/"+runId);
assert.deepEqual([run.id,run.head_sha,run.head_branch,run.run_attempt,run.event,run.status,run.conclusion,run.path,run.repository.full_name,run.head_repository.full_name],
	[runId,verifier,tag,1,"create","completed","success",".github/workflows/candidate-systems-host-null.yml",repo,repo]);
const job=only(api("runs/"+runId+"/attempts/1/jobs?per_page=100").jobs);
assert.deepEqual([job.id,job.run_attempt],[repair?150742921383:150311450523,1]);
assert.deepEqual([job.run_id,job.head_sha,job.name,job.status,job.conclusion],[runId,verifier,"Installed HostNull in C, C++, Rust and WIT/WASI","completed","success"]);
for(const step of ["Rebuild both releases and execute all four relocated hosts twice","Retain the ordinary systems release and both original results","Retain the reviewed systems release and both original results","Independently run stock nullable consumers and installed CMake applications","Retain independent default deployment observations"])
	assert.equal(only(job.steps.filter(s=>s.name===step)).conclusion,"success");
const logBytes=corpusApi("jobs/"+job.id+"/logs"),log=logBytes.toString("utf8"),artifacts=api("runs/"+runId+"/artifacts?per_page=100").artifacts;assert.equal(artifacts.length,3);
const events=log.split(/\r?\n/u).filter(s=>/^\d{4}-\d\d-\d\dT[\d:.]+Z /u.test(s)).map(s=>s.slice(s.indexOf("Z ")+2));
const upload=name=>{
	const a=api("artifacts/"+only(artifacts.filter(a=>a.name===name)).id);
	assert.deepEqual([a.expired,a.workflow_run.id,a.workflow_run.head_sha,a.workflow_run.head_branch,a.workflow_run.repository_id,a.workflow_run.head_repository_id],[false,runId,verifier,tag,run.repository.id,run.repository.id]);
	checkUploadEvent(events,a);return a;
};
const meta=a=>({id: a.id,bytes: a.size_in_bytes,digest: a.digest}),routes=["ordinary","reviewed"];
const deployed=upload("systems-null-deployment-"+candidate+"-"+verifier),observations=await withBoundedCandidateArchive(deployed,null,1,async root=>
	Object.fromEntries(await Promise.all(routes.map(async r=>[r,JSON.parse(await readFile(join(root,r+".json")))]))));
const records={},positions=new Set(),roots=new Set();
for(const route of routes)
{
	const pin=only([...log.matchAll(new RegExp("Z "+route+" verified systems HostNull ([a-f0-9]{64})\\r?$","gmu"))])[1];
	const a=upload("candidate-systems-host-null-"+route+"-"+candidate+"-"+verifier),d=observations[route];
	assert.deepEqual([d.route,d.verifier,d.candidate,d.comparison],[route,verifier,candidate,pin]);
	records[route]=await withBoundedCandidateArchive(a,null,300,async root=>{
		const original=JSON.parse(await readFile(join(root,"comparison.json")));
		for(const row of original.builds)for(const h of [row.cache.root,row.cache.output])
		{assert.ok(!roots.has(h));roots.add(h);}
		const r=await checkSystemsNullRoute({root,route,cwd,blob,comparison: pin,release: {candidate,verifier},execute: repair?namedSystemsNullRust:undefined});
		if(repair)comparePortableInstalls("rust",d.local.cargo,r.local);
		const witnessed=await checkNullableDeployment({...r,local: d.local});assert.deepEqual(witnessed,d.positions);
		for(const p of witnessed)
		{
			assert.ok(!positions.has(p));positions.add(p);
		}
		return {upload: meta(a),comparison: pin,builds: original.builds.map(b=>({cache: b.cache,tap: b.tap,report: b.report})),facts: r.facts,packages: r.packages,local: d.local,positions: witnessed,...repair?{sources: r.sources,cargo: r.local,executions: r.observations}:{}};
	});
}
assert.equal(roots.size,8);assert.equal(records.ordinary.facts.semantic,records.reviewed.facts.semantic);
for(const k of ["tree","binding","model","receipt"])assert.notEqual(records.ordinary.facts[k],records.reviewed.facts[k]);
const provenance={run: runId,attempt: 1,job: job.id,logSha256: sha256(logBytes),deploymentUpload: meta(deployed)};
if(repair)
{
	clean();assert.equal(positions.size,40);assert.deepEqual(records.ordinary.sources,records.reviewed.sources);
	assert.equal(new Set(Object.values(records).flatMap(r=>Object.values(r.packages).map(p=>p.archive))).size,8);
	const result=canonicalJson({scope: "repaired-systems-host-null",candidate,verifier,provenance,records,observed: [...positions].sort()});
	await writeFile(resolve(out),result,{flag: "wx"});console.log("Verified 40 repaired nullable cases: "+sha256(result));process.exit(0);
}
const verifierRoot=fileURLToPath(new URL("..",import.meta.url)),gate=spawnSync(process.execPath,["scripts/candidate-release-gaps.mjs","--check"],{cwd: verifierRoot,encoding: "utf8",maxBuffer: 16<<20});
assert.ifError(gate.error);assert.equal(gate.status,2,gate.stderr);const frozen=JSON.parse(gate.stdout);
assert.deepEqual([frozen.candidate,frozen.status],["226b7fe8db2bfef130b0587bcfabd9b218e1f759","blocked"]);
const claimed=[...positions].filter(p=>!p.startsWith("rust/")).sort(),missing=frozen.cells.missingInstalledReceipt.filter(id=>id.split("/")[1]==="host-null").sort();
assert.deepEqual(claimed,missing);assert.equal(claimed.length,30);assert.equal(positions.size,40);
await writeFile(resolve(out),canonicalJson({candidate,verifier,baseline: frozen.candidate,provenance,records,observed: [...positions].sort(),formerlyMissingInstalled: claimed}),{flag: "wx"});
console.log("30 formerly missing installed positions; 10 independently corroborated Rust positions");
