/** @file Combine the collections and compounds receipts without duplicating native value positions. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {nativeValueDeliveries,valueParents} from "./lib/repaired-native-value-deliveries.mjs";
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
const raw=canonicalJson({scope: control?"historical-native-value-controls":"reinstalled-repaired-native-values",suites,...control?{}:{positions: [...positions].sort()}});
await writeFile(dest,raw,{flag: "wx"});console.log((control?"Historical native controls":"Reinstalled native positions: "+positions.size)+"; SHA256 "+sha256(raw));
