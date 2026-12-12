/** @file Combine the collections and compounds receipts without duplicating native value positions. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {nativeValueDeliveries,repairedValueProducer,valueParents} from "./lib/repaired-native-value-deliveries.mjs";
import {checkNativeValueRun} from "./lib/repaired-native-value-run.mjs";
import {corpusApi} from "./lib/candidate-corpus-upload.mjs";
const [mode,dir,dest,...rest]=process.argv.slice(2),control=mode==="--controls";
assert.ok((control||mode==="--repair")&&dir&&dest&&!rest.length);
const suites={},positions=new Set(),jobs=new Set(),logs=new Set(),uploads=new Set(),runs=new Set();
for(const suite of Object.keys(valueParents))
{
	const path="../docs/evidence/successor-c601940/native-values/"+suite+"-hosted.json",prior=await readFile(new URL(path,import.meta.url));
	const raw=await readFile(join(dir,suite+".json"),"utf8"),r=JSON.parse(raw);assert.equal(raw,canonicalJson(r));assert.equal(r.suite,suite);
	const changes=nativeValueDeliveries(prior,r,control);suites[suite]=control?r:{...r,changes};
	runs.add(r.hosted.run);jobs.add(r.hosted.job);uploads.add(r.hosted.upload);logs.add(r.log);
	if(!control)for(const p of r.observedPositions)positions.add(p);
}
assert.deepEqual([runs.size,jobs.size,uploads.size,logs.size],[1,2,2,2]);
if(!control)
{
	const [id]=runs,api=p=>JSON.parse(corpusApi("runs/"+id+p)),run=api(""),page=api("/artifacts?per_page=100"),jobPage=api("/attempts/1/jobs?per_page=100");
	assert.deepEqual([run.id,run.head_sha,run.head_branch,run.path,run.event],[id,repairedValueProducer,"ci/vo1224-repaired-native-values/"+repairedValueProducer,".github/workflows/successor-native-values.yml","create"]);
	checkNativeValueRun(run,page,null);assert.equal(jobPage.total_count,2);assert.equal(jobPage.jobs.length,2);
	for(const [suite,r] of Object.entries(suites))
	{
		const [a]=page.artifacts.filter(a=>a.id===r.hosted.upload),[j]=jobPage.jobs.filter(j=>j.id===r.hosted.job);
		assert.deepEqual([a.name,a.digest,a.size_in_bytes,a.expired],["native-values-"+suite+"-"+r.product,r.hosted.digest,r.hosted.bytes,false]);
		assert.deepEqual([j.name,j.run_id,j.head_sha,j.status,j.conclusion],[suite+" – stock pkg-config and CMake",id,repairedValueProducer,"completed","success"]);
	}
}
const raw=canonicalJson({scope: control?"historical-native-value-controls":"reinstalled-repaired-native-values",suites,...control?{}:{positions: [...positions].sort()}});
await writeFile(dest,raw,{flag: "wx"});console.log((control?"Historical native controls":"Reinstalled native positions: "+positions.size)+"; SHA256 "+sha256(raw));
