/** @file Replay one authentic installed record upload against terminal host logs and the pinned public caller. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { realpath,writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { canonicalJson,sha256 } from "../src/capsule/node.mjs";
import { corpusApi } from "./lib/candidate-corpus-upload.mjs";
import { withBoundedCandidateArchive } from "./lib/candidate-bounded-archive.mjs";
import { checkInstalledFieldsOrigin,installedFieldLane,componentFieldHosts } from "./lib/candidate-installed-fields-origin.mjs";
import { replayInstalledFields } from "./lib/candidate-installed-fields-replay.mjs";
import { corpusCandidate } from "./lib/candidate-npm-corpus.mjs";

const [checkout,host,out,zip,...extra]=process.argv.slice(2),lane=installedFieldLane(host);assert.ok(out && !extra.length);
const component=Object.hasOwn(componentFieldHosts,host),suite=componentFieldHosts[host]??host+"-collections";
const cwd=await realpath(checkout),output=resolve(out),saved=zip && await realpath(zip);
process.chdir(component ? fileURLToPath(new URL("../",import.meta.url)) : cwd);
const git=(...args)=>execFileSync("git",args,{cwd}),clean=()=>assert.equal(git("status","--porcelain","--untracked-files=no").length,0);
assert.equal(git("rev-parse","HEAD").toString().trim(),corpusCandidate);clean();
const api=p=>JSON.parse(corpusApi(p)),run=api("runs/"+lane.run),job=api("jobs/"+lane.jobs[host]);assert.equal(job.conclusion,"success","Selected host must finish successfully");
const list=api("runs/"+lane.run+"/artifacts?per_page=100");assert.equal(list.total_count,list.artifacts.length);assert.ok(list.total_count<=(component ? 2 : host==="python" ? 1 : 4));
const match=list.artifacts.filter(a=>a.name==="candidate-"+suite+"-"+corpusCandidate+"-"+lane.verifier);assert.equal(match.length,1);
const a=api("artifacts/"+match[0].id);assert.equal(a.id,match[0].id);checkInstalledFieldsOrigin(host,run,job,a);
const log=corpusApi("jobs/"+job.id+"/logs"),events=log.toString().split(/\r?\n/u).filter(l=>/^\d{4}-\d\d-\d\dT[\d:.]+Z /u.test(l)).map(l=>l.slice(l.indexOf("Z ")+2));
await withBoundedCandidateArchive(a,saved,256,async root=>{
	const replay=component ? (await import("./lib/candidate-component-field-replay.mjs")).replayComponentFields : replayInstalledFields;
	const data=await replay(root,host,events,lane.verifier,p=>git("show",corpusCandidate+":"+p));clean();
	const hosted={run: run.id,job: job.id,attempt: 1,upload: a.id,bytes: a.size_in_bytes,digest: a.digest,conclusion: job.conclusion};
	const receipt=canonicalJson({schemaVersion: 1,scope: component ? "installed-component-record-fields" : "installed-downstream-record-fields",candidate: corpusCandidate,verifier: lane.verifier,host,hosted,log: sha256(log),...data});
	await writeFile(output,receipt,{flag: "wx"});console.log(host+" installed fields replay: "+sha256(receipt));
});
