/** @file Recover original Maven and NuGet packages by their established accepted receipts, not a rebuild. */
import assert from "node:assert/strict";
import {cp,mkdir,mkdtemp,rename,rm,writeFile} from "node:fs/promises";
import {dirname,join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../src/release/package-set-receipt.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {corpusApi} from "./lib/candidate-corpus-upload.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {checkUploadEvent} from "./lib/candidate-actions-upload.mjs";
import {managedControlPins as pins,originalManagedControl} from "./lib/managed-signature-controls.mjs";
const [suite,destination,...extra]=process.argv.slice(2);assert.ok(Object.hasOwn(pins,suite)&&destination&&!extra.length);
const r=await originalManagedControl(suite),direct=suite==="direct-fin",groups=direct?Object.fromEntries(Object.entries(r.routes).map(([k,v])=>[k,v.group])):r.groups;
const api=p=>JSON.parse(corpusApi(p)),{run,job,attempt,uploads}=r.hosted,meta=api("runs/"+run),j=api("jobs/"+job),repo="seanmorris/lean-bridge";
const verifier=Object.values(groups)[0].verifier;
assert.deepEqual([meta.run_attempt,meta.head_sha,meta.repository.full_name,meta.head_repository.full_name,meta.status,meta.conclusion,meta.event],[1,verifier,repo,repo,"completed","success","create"]);
assert.deepEqual([j.run_id,j.run_attempt,j.head_sha,j.status,j.conclusion,attempt],[run,1,verifier,"completed","success",1]);
const log=corpusApi("jobs/"+job+"/logs");assert.equal(sha256(log),r.log);
const events=log.toString().split(/\r?\n/u).filter(s=>/^\d{4}-\d\d-\d\dT[\d:.]+Z /u.test(s)).map(s=>s.slice(s.indexOf("Z ")+2));
const dest=resolve(destination),work=await mkdtemp(join(dirname(dest),".managed-signature-control-")),rows=[];
try
{
	for(const [route,g] of Object.entries(groups))
	{
		assert.deepEqual([g.candidate,g.verifier,g.route,g.trials.length],[corpusCandidate,verifier,route,2]);
		const record=direct?r.routes[route]:r.records[route],trials=direct?record.originals:[record.first.trial,record.second.trial];
		assert.deepEqual(trials.map(t=>sha256(canonicalJson(t))),g.trials.map(t=>t.original));assert.deepEqual(trials[0].release,trials[1].release);
		assert.equal(g.trials[0].semantic,g.trials[1].semantic);const release=trials[0].release,key=direct?route:"first-"+route.split("-")[0],u=uploads[key];
		const id=u.id??u.upload,a=api("artifacts/"+id),name="managed-"+suite+"-"+key+"-"+corpusCandidate+"-"+verifier;
		assert.deepEqual([a.id,a.expired,a.name,a.size_in_bytes,a.digest,a.workflow_run.id,a.workflow_run.head_sha,a.workflow_run.repository_id,a.workflow_run.head_repository_id],
			[id,false,name,u.bytes,u.zip??u.digest,run,verifier,meta.repository.id,meta.repository.id]);
		checkUploadEvent(events,a);
		await withBoundedCandidateArchive(a,null,240,async root=>{
			const handoff=direct?join(root,"handoff"):root;
			const verify=async path=>{
				const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(path,"package-set-receipt.json")});
				assert.deepEqual([result.receiptSha256,receipt.source.treeSha256],[release.receipt,release.tree??release.sourceTree]);
				assert.deepEqual(Object.fromEntries(receipt.packages.map(p=>[p.target,p.artifacts])),release.archives);
			};await verify(handoff);
			const path=join(work,route);await mkdir(path);await cp(handoff,join(path,"handoff"),{recursive: true,errorOnExist: true,force: false});await verify(join(path,"handoff"));
		});
		rows.push({route,id,release,group: sha256(canonicalJson(g))});console.log("Authenticated historic",suite,route,id);
	}
	assert.equal(rows.length,2);const bytes=canonicalJson({scope: "archived-managed-signature-control",suite,product: corpusCandidate,certificate: pins[suite],run,job,attempt,log: r.log,rows});
	await writeFile(join(work,"control.json"),bytes,{flag: "wx"});await mkdir(dest);await rename(work,dest);
}finally
{await rm(work,{recursive: true,force: true});}
