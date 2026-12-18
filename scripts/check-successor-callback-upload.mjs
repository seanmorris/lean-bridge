/** @file Reconcile a successful callback job with its authenticated package bytes and installed callers. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile,writeFile} from "node:fs/promises";
import {basename,join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../src/release/package-set-receipt.mjs";
import {readClosedPackageTarGz} from "../tests/helpers/closed-package-tar.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {checkoutCallbackCaller} from "./lib/candidate-callback-sdk-caller.mjs";
import {directIdentityContract,directIdentitySource} from "./lib/candidate-callable-identity.mjs";
import {callbackMovePins,callbackSdkFailures} from "./lib/candidate-callback-sdk-verdict.mjs";
import {cFamilyPositionFacts} from "./lib/candidate-c-family-positions.mjs";
import {cRoutes,nativeCorpusSuites} from "./lib/candidate-c-family-corpus.mjs";
import {corpusApi} from "./lib/candidate-corpus-upload.mjs";
import {checkCorpusTap} from "./lib/candidate-npm-corpus.mjs";
import {callbackRun,repairedCallbackJobs} from "./lib/successor-callback-runs.mjs";
import {replayNativeCallbackInstall} from "./lib/repaired-callback-sdk-install.mjs";
import {checkUploadEvent} from "./lib/candidate-actions-upload.mjs";
import {compareNativeSdkDeliveries} from "./lib/repaired-callback-sdk-observations.mjs";

const args=process.argv.slice(2),control=args.at(-1)==="--rehearse";if(control)args.pop();
const [suite,dest,mode,...extra]=args;if(control)assert.equal(mode,"--unified","Only the earlier release is a control");
assert.ok(dest && !extra.length && Object.hasOwn(callbackMovePins,suite),"Expected native callback suite and new receipt path");
const {runId,verifier,product,prefix}=callbackRun(mode);
const repo="seanmorris/lean-bridge",tag=prefix+verifier;
const json=p=>JSON.parse(corpusApi(p)),run=json("runs/"+runId),[profile,fixture,,title]=nativeCorpusSuites[suite];
assert.deepEqual([run.id,run.run_attempt,run.event,run.head_branch,run.head_sha,run.path],[runId,1,"create",tag,verifier,".github/workflows/successor-callback-sdk.yml"]);
assert.deepEqual([run.repository.full_name,run.head_repository.full_name],[repo,repo]);
const jobs=json("runs/"+runId+"/attempts/1/jobs?per_page=100").jobs;
const only=xs=>{assert.equal(xs.length,1);return xs[0];};
const job=only(jobs.filter(j=>j.name===suite+" – compare two builds and run both installed routes"));
if(mode==="--repair")assert.equal(job.id,repairedCallbackJobs[suite]);
assert.deepEqual([job.run_id,job.head_sha,job.status,job.conclusion],[runId,verifier,"completed","success"]);
for(const step of ["Execute original tests and check each unchanged relocated caller","Retain exact packages, both original TAP logs, and deployment observations"])
	assert.equal(only(job.steps.filter(s=>s.name===step)).conclusion,"success");
const uploads=json("runs/"+runId+"/artifacts?per_page=100").artifacts;
const a=json("artifacts/"+only(uploads.filter(a=>a.name==="successor-"+suite+"-"+product)).id);
assert.deepEqual([a.expired,a.workflow_run.id,a.workflow_run.head_sha,a.workflow_run.head_branch,a.workflow_run.repository_id,a.workflow_run.head_repository_id],[false,runId,verifier,tag,run.repository.id,run.repository.id]);
const original=await readFile(new URL("../docs/evidence/candidate-226b7fe8/c-family-"+suite+".json",import.meta.url));
assert.equal(sha256(original),callbackMovePins[suite]);const previous=JSON.parse(original),caller=await checkoutCallbackCaller(suite);
const restore=control||mode==="--repair",installs={};let log;
if(restore)
{
	assert.equal(job.runner_group_name,"GitHub Actions");const raw=corpusApi("jobs/"+job.id+"/logs");log=sha256(raw);
	const events=raw.toString().split(/\r?\n/u).filter(s=>/^\d{4}-\d\d-\d\dT[\d:.]+Z /u.test(s)).map(s=>s.slice(s.indexOf("Z ")+2));
	checkUploadEvent(events,a);if(!control)assert.ok(events.includes(suite+" repaired test "+previous.test+" caller "+sha256(caller)));
}
const result=await withBoundedCandidateArchive(a,null,230,async root=>{
	const get=path=>readFile(join(root,path)),comparison=await get("comparison.json"),c=JSON.parse(comparison);
	assert.deepEqual([c.candidate,c.verifier,c.suite,c.testSha256,c.passes,c.rows.map(r=>r.route)],[product,verifier,suite,previous.test,["first","second"],cRoutes]);
	// Bind the receipt to the producer that actually ran, not to future verifier edits.
	const originalRunner=execFileSync("git",["show",verifier+":scripts/run-successor-callback-qualification.mjs"],{cwd: new URL("../",import.meta.url)});
	assert.equal(c.verifierSourceSha256,sha256(originalRunner));
	const routes={},taps={},positions=new Set();
	for(const pass of ["first","second"])
	{
		const tap=await get(pass+"/run.tap");checkCorpusTap(tap.toString(),title);taps[pass]=sha256(tap);
		const {reports}=JSON.parse(await get(pass+"/report.json"));assert.deepEqual(reports.map(r=>r.path),cRoutes);
		for(const [i,route] of cRoutes.entries())
		{
			const prefix=pass+"/"+route+"/",d=join(root,prefix,"handoff"),shared=join(root,"first",route,"handoff");
			const r=c.rows[i],old=previous.rows.find(x=>x.path===route),modelBytes=await get(prefix+"model.json"),model=JSON.parse(modelBytes);
			const {receipt,result: checked}=await readVerifiedPackageSetReceipt({receiptPath: join(d,"package-set-receipt.json"),artifactRoot: shared});
			const pkg=only(receipt.packages),artifact=only(pkg.artifacts),observation=reports[i];
			assert.deepEqual([pkg.target,pkg.profile,pkg.runtimeIdentity,artifact,checked.receiptSha256,receipt.source.treeSha256],[profile,"native-library-v1",r.runtime,r.archive,r.receipt,old.sourceTree]);
			assert.deepEqual([observation.receiptSha256,observation.modelSha256,observation.checks,observation.packages],[r.receipt,old.model,old.checks,[pkg]]);
			assert.ok(observation.offlineInstall && observation.compilerFreePath && observation.sourceRemovedBeforeInstallation);
			assert.deepEqual([r.model,sha256(modelBytes),r.binding,model.bindingIrSha256,r.source,r.checks,r.stdout,r.caller],[old.model,old.model,old.binding,old.binding,old.sourceTree,old.checks,old.stdout,sha256(caller)]);
			assert.equal(r.caller,old.caller);
			const facts=cFamilyPositionFacts(fixture,model.bindingIr,profile,caller.toString());assert.deepEqual(facts,previous.scopes[profile]);
			for(const f of facts)for(const pos of f.positions)positions.add([profile,f.shape,route,pos].join("/"));
			if(fixture==="callables")
			{
				assert.equal(directIdentitySource(profile,caller.toString()),old.caller);
				const identity=directIdentityContract(model.bindingIr);
				assert.deepEqual(identity,previous.identity[profile+"/"+route]);
				for(const [shape,site] of Object.entries(identity))positions.add([profile,shape,route,site.position].join("/"));
			}
			let evidence=routes[route];
			if(pass==="first")
			{
				const members=readClosedPackageTarGz(await readFile(join(shared,artifact.path)),{root: basename(artifact.path,".tar.gz")});
				const raw=members.get("lean-bridge-package.json"),manifest=JSON.parse(raw);
				assert.deepEqual([...members.keys()].sort(),[...Object.keys(manifest.files),"lean-bridge-package.json"].sort());
				const selected={};
				for(const lib of old.libraries)
				{
					const path="lib/"+lib;selected[lib]=sha256(members.get(path));assert.equal(selected[lib],manifest.files[path].sha256);
				}
				const name=fixture==="structured-callables"?"structured":"callables";
				assert.equal(sha256(members.get("include/"+name+(profile==="cpp"?".hpp":".h"))),old.header);
				evidence=routes[route]={...r,header: old.header,manifest: sha256(raw),selected,deployments: {}};
				if(restore)installs[route]=await replayNativeCallbackInstall(suite,{...old,archive: artifact,receipt: r.receipt,runtime: r.runtime,manifest: evidence.manifest},join(shared,artifact.path),caller,selected);
			}
			const deployment=await get(prefix+"deployment.json"),obs=JSON.parse(deployment);
			assert.deepEqual([obs.status,obs.route,obs.suite,obs.packageSet,obs.failed],["passed",route,suite,r.receipt,[]]);
			assert.deepEqual(callbackSdkFailures(obs.trial,{...old,receipt: r.receipt,archive: artifact,manifest: evidence.manifest},suite),[]);
			for(const stage of [obs.trial.buildTree,...Object.values(obs.trial.installed),...Object.values(obs.trial.relocated)])
				assert.deepEqual(stage.selected,evidence.selected);
			evidence.deployments[pass]=sha256(deployment);
		}
	}
	return {comparison: sha256(comparison),taps,routes,observedPositions: [...positions].sort()};
});
const hosted={run: runId,attempt: 1,job: job.id,upload: a.id,bytes: a.size_in_bytes,digest: a.digest};
const base={product,verifier,suite,hosted,...result},record={...base,...restore?{scope: control?"historical-native-sdk-control":"repaired-installed-native-sdk",log,installs}:{}};
if(restore)
{
	const parent=await readFile(new URL("../docs/evidence/successor-c601940/native-callbacks/"+suite+"-hosted.json",import.meta.url));
	if(control)
	{assert.equal(parent.toString(),canonicalJson(base));record.controlParent=sha256(parent);}
	record.deliveries=compareNativeSdkDeliveries(suite,parent,record,control);
}
await writeFile(resolve(dest),canonicalJson(record),{flag: "wx"});
console.log(suite+": validated both builds, both routes; "+result.observedPositions.length+" distinct witnessed positions");
