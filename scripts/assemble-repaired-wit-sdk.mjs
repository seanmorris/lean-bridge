/** @file Join four independent SDK installs; never mix historical controls with repaired release qualifications. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {compareWitReinstall,witSdkParents} from "./lib/repaired-wit-deliveries.mjs";
const [mode,dir,out,...extra]=process.argv.slice(2),control=mode==="--controls";assert.ok((control||mode==="--repair")&&dir&&out&&!extra.length);
const suites={},positions=new Set(),jobs=new Set(),uploads=new Set(),runs=new Set();
for(const [suite,[parent]] of Object.entries(witSdkParents))
{
	const previous=await readFile(new URL("../docs/evidence/successor-c601940/wit-sdk/"+suite+"-hosted.json",import.meta.url));
	const b=await readFile(join(dir,suite+(control?"-control":"")+".json"),"utf8"),r=JSON.parse(b);assert.equal(b,canonicalJson(r));
	const d=compareWitReinstall(suite,previous,r,control);if(!control)assert.deepEqual(d,r.deliveries);
	for(const p of r.observedPositions)positions.add(p);jobs.add(r.hosted.job);uploads.add(r.hosted.upload);runs.add(r.hosted.run);
	suites[suite]=control?{parent,upload: r.hosted.upload,fresh: r.fresh}:r;
}
assert.deepEqual([positions.size,jobs.size,uploads.size,runs.size],[264,4,4,1]);
const bytes=canonicalJson({scope: control?"historical-wit-sdk-controls":"four-suite-repaired-wit-sdk",suites,...control?{}:{positions: [...positions].sort()}});
await writeFile(out,bytes,{flag: "wx"});console.log((control?"WIT controls":"264 distinct WIT positions")+": "+sha256(bytes));
