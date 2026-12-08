/** @file Reproduce the three frozen review documents from the separate ordinary interface-extraction job. */
import assert from "node:assert/strict";
import {mkdir,readFile,readdir,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {parseHostPublic} from "../src/analyze/host-records.mjs";
import {checkUploadEvent,singleAttemptJob} from "./lib/candidate-actions-upload.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {corpusApi} from "./lib/candidate-corpus-upload.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
const [dest,...rest]=process.argv.slice(2);assert.ok(dest && !rest.length);
const verifier="54ca68a5526a79a799abae0f419505d80eea163d",runId=48190980611,jobId=147918396662,upload=16231452548,api=p=>JSON.parse(corpusApi(p));
const run=api("runs/"+runId),job=singleAttemptJob(api,run),a=api("artifacts/"+upload),list=api("runs/"+runId+"/artifacts?per_page=2");
assert.deepEqual([run.id,run.repository.full_name,run.head_repository.full_name,run.head_sha,run.head_branch,run.event,run.path,run.conclusion],[runId,"seanmorris/lean-bridge","seanmorris/lean-bridge",verifier,"ci/vo1224-npm-gap-interfaces/"+verifier,"create",".github/workflows/candidate-npm-gap-interfaces.yml","success"]);
assert.deepEqual([job.id,job.head_sha,job.conclusion],[jobId,verifier,"success"]);
for(const step of ["Install only the host compiler and pinned Node dependencies","Elaborate exports from ordinary Lean source for separate review","Retain only the public interfaces and their source identities"])
	assert.deepEqual(job.steps.filter(s=>s.name===step).map(s=>s.conclusion),["success"]);
assert.deepEqual([list.total_count,list.artifacts.map(v=>v.id),a.workflow_run.id,a.workflow_run.head_sha,a.name,a.expired],[1,[upload],runId,verifier,"npm-gap-interfaces-"+corpusCandidate+"-"+verifier,false]);
assert.deepEqual([a.size_in_bytes,a.digest],[6536,"sha256:2e9b870e57fc9db03ed1d0d1c23495d96693fea953dd9efdb47b304fc9fe105b"]);
const events=corpusApi("jobs/"+job.id+"/logs").toString().split(/\r?\n/u).filter(s=>/^\d{4}-\d\d-\d\dT[\d:.]+Z /u.test(s)).map(s=>s.slice(s.indexOf("Z ")+2));checkUploadEvent(events,a);
const docs=new Map();await withBoundedCandidateArchive(a,null,1,async root=>{
	assert.deepEqual((await readdir(root)).sort(),["Gauge.json","Pulls.json","Workshop.json","manifest.json"]);
	const manifest=JSON.parse(await readFile(join(root,"manifest.json")));
	assert.deepEqual([manifest.candidate,manifest.verifier,manifest.scope],[corpusCandidate,verifier,"ordinary-interfaces-for-review"]);
	assert.deepEqual(manifest.rows.map(r=>r.module),["Pulls","Workshop","Gauge"]);
	for(const {module,binding} of manifest.rows)
	{
		const raw=await readFile(join(root,module+".json"),"utf8"),ordinary=parseHostPublic(raw,module!=="Pulls");
		assert.equal(raw,canonicalJson(ordinary));assert.equal(sha256(raw),binding);
		assert.equal(events.filter(s=>s===module+" ordinary interface "+binding).length,1);
		const reviewed=structuredClone(ordinary),get=short=>reviewed.declarations.find(d=>d.source.declaration===module+"."+short);
		if(module==="Gauge")
		{
			const fields=reviewed.types.find(t=>t.id==="lean:Gauge.Pair").fields,box=reviewed.types.find(t=>t.id==="host:meter.Box");
			assert.deepEqual(fields.map(f=>f.name),["lead","sample","sequence","spare"]);
			assert.deepEqual([box.kind,box.host],["resource",{identity: "weak-canonical",dynamic: false,targets: ["javascript"]}]);
			for(const i of [0,3]) assert.deepEqual(fields[i].type,{kind: "named",id: box.id});
			for(const site of [get("flip").parameters[0],get("flip").result]) assert.deepEqual(site.type,{kind: "named",id: "lean:Gauge.Pair"});
			fields[0].documentation.summary="The original application meter.";
		}
		else
		{
			const sync=module==="Pulls",mode=sync?"iterator":"async-iterator",protocols=sync?{sequence: "next",checked: "nextChecked",units: "nextUnit",replies: "nextReply"}:{openCursor: "pull"};
			assert.deepEqual(reviewed.declarations.filter(d=>d.resultMode===mode).map(d=>d.source.declaration).sort(),Object.keys(protocols).map(n=>module+"."+n).sort());
			for(const [open,next] of Object.entries(protocols))
			{
				const d=get(open);assert.deepEqual(d.source.extensions["lean-bridge.dev/pull-protocol"],{open: module+"."+open,next: module+"."+next,close: module+(sync?".finish":".close")});
			}
			if(sync)
			{
				assert.deepEqual(get("sequence").result.type,{kind: "primitive",name: "uint32"});
				get("sequence").documentation.summary="Pull successive integers on demand; ending iteration closes this cursor.";
			}
			else
			{
				assert.deepEqual(get("openCursor").result.type,{kind: "named",id: "host:meter.Box"});
				get("openCursor").documentation.summary="Pull the application's meter asynchronously; closing the cursor resets its level.";
			}
		}
		const bytes=canonicalJson(reviewed);assert.notEqual(sha256(bytes),binding);assert.deepEqual(parseHostPublic(bytes,module!=="Pulls"),reviewed);docs.set(module,bytes);
	}
});
const out=resolve(dest);await mkdir(out);for(const [module,bytes] of docs)
{await writeFile(join(out,module+".binding-ir.json"),bytes,{flag: "wx"});console.log(module+" reviewed "+sha256(bytes));}
