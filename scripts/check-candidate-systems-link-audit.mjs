/** @file Authenticate the historical native deployment-path diagnostic. This report awards no matrix cells. */
import assert from "node:assert/strict";
import {readdir,readFile,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {checkUploadEvent,singleAttemptJob} from "./lib/candidate-actions-upload.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {corpusApi} from "./lib/candidate-corpus-upload.mjs";
import {checkInstalledSuiteOrigin} from "./lib/candidate-installed-origin.mjs";
import {systemsInspection} from "./lib/candidate-systems-null-cells.mjs";
import {linkageModes,linkageProject} from "./lib/candidate-systems-null-linkage.mjs";
import {systemsHostNull} from "./lib/candidate-systems-null-packages.mjs";

const [out,...extra]=process.argv.slice(2);assert.ok(out && !extra.length);
const suite="systems-null-link-audit",lane={
	host: "systems",only: suite,tag: suite
	, verifier: "81eea747582930531f00bbf07dd2fd1a8bacbb4c"
	, run: 48152513061,job: 147783104797
	, workflow: "candidate-systems-null-replay.yml"
	, title: "Inspect public pkg-config and CMake deployment paths"
	, requireSuccess: true,maxMiB: 1
	, setup: ["Check out the independent release verifier","Check out the exact application callers","Install only the downstream tools"]
	, execution: "Compile with the shipped metadata and inspect each executable's search path"
	, uploadStep: "Retain the actual linker metadata and source-free application outcomes"
};
const api=p=>JSON.parse(corpusApi(p)),run=api("runs/"+lane.run),job=singleAttemptJob(api,run),list=api("runs/"+lane.run+"/artifacts?per_page=100");
assert.deepEqual([list.total_count,list.artifacts.map(a=>a.id)],[1,[16212131517]]);const a=api("artifacts/"+list.artifacts[0].id);
checkInstalledSuiteOrigin(lane,suite,run,job,a);
const log=corpusApi("jobs/"+job.id+"/logs"),events=log.toString().split(/\r?\n/u).filter(s=>/^\d{4}-\d\d-\d\dT[\d:.]+Z /u.test(s)).map(s=>s.slice(s.indexOf("Z ")+2));checkUploadEvent(events,a);
const report=await withBoundedCandidateArchive(a,null,1,async root=>{
	assert.deepEqual(await readdir(root),["systems.json"]);const raw=await readFile(join(root,"systems.json")),r=JSON.parse(raw),digest=sha256(raw);
	assert.equal(raw.toString(),canonicalJson(r));assert.equal(r.scope,"systems-host-null-link-audit");
	assert.equal(sha256(canonicalJson({...r,scope: "systems-host-null-inspect",rows: r.rows.map(row=>({...row,local: null}))})),systemsInspection);
	const messages=[],routes={};for(const row of r.rows)
	{
		const hosts={};messages.push(row.route+": authenticate original systems upload "+r.hosted.uploads[row.route].id);
		assert.deepEqual(Object.keys(row.local).sort(),["c","cpp","wit-wasi"]);
		for(const p of ["c","cpp","wit-wasi"])
		{
			const pkg=row.packages[p],modes=linkageModes(p),details={},initial={code: 0,stderr: "",stdout: "host-null-"+p+":"+systemsHostNull[p].checks+"\n"};
			const need=p==="wit-wasi"?"libhost_null_demo_wasmtime.so":"libhost_null_demo.so";
			assert.deepEqual(Object.keys(row.local[p]).sort(),[...modes].sort());
			for(const mode of modes)
			{
				const v=row.local[p][mode],origin=mode.endsWith("-origin");assert.deepEqual(v.first,initial);
				assert.deepEqual(v.closure,{receiptSha256: pkg.inner,packageFileSetSha256: pkg.fileSet});
				assert.equal(v.archive,pkg.archive);assert.equal(v.caller,row.sources["tests/fixtures/host-null-consumers/"+p+"."+systemsHostNull[p].ext]);
				assert.equal(v.project,mode==="pkg-config"?null:sha256(linkageProject(p,mode)));assert.match(v.executable,/^[a-f0-9]{64}$/u);
				assert.equal(v.pcFlags,row.local[p]["pkg-config"].pcFlags);assert.equal(v.metadata,row.local[p]["pkg-config"].metadata);
				assert.ok(v.linked.some(([k,n])=>k==="NEEDED" && n===need));const paths=v.linked.filter(([k])=>k==="RUNPATH");assert.equal(paths.length,1);
				const search=paths[0][1].split(":");assert.equal(search.some(s=>s.startsWith("$ORIGIN/")),origin);
				assert.equal(search.some(s=>s.startsWith("<application>/app/")),!origin || p==="wit-wasi");
				assert.deepEqual(v.relocated,origin?initial:{code: 127,stdout: "",stderr: "<application>/moved/build/consumer: error while loading shared libraries: "+need+": cannot open shared object file: No such file or directory\n"});
				details[mode]={project: v.project,executable: v.executable,runpath: search,first: v.first.code,relocated: v.relocated.code};
				messages.push(p+" "+mode+" moved without loader overrides: "+v.relocated.code);
			}
			const {pcFlags,metadata}=row.local[p]["pkg-config"];hosts[p]={archive: pkg.archive,metadata,pcFlags,details};
		}
		routes[row.route]=hosts;
	}
	messages.push("Systems nullable release receipt: "+digest);assert.deepEqual(events.filter(s=>/^(ordinary|reviewed): authenticate original systems upload | moved without loader overrides: |^Systems nullable release receipt: /u.test(s)),messages);
	return {candidate: r.candidate,inspection: systemsInspection,report: digest,routes};
});
const receipt={...report,scope: suite,verifier: lane.verifier,run: lane.run,job: lane.job,attempt: 1,upload: a.id,bytes: a.size_in_bytes,digest: a.digest,log: sha256(log)};
await writeFile(resolve(out),canonicalJson(receipt),{flag: "wx"});console.log("Authenticated systems deployment diagnostic: "+sha256(canonicalJson(receipt)));
