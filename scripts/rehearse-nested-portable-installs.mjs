/** @file Rehearse each location, mode and native toolchain against an authenticated earlier release. */
import assert from "node:assert/strict";
import {readFile,realpath,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusApi} from "./lib/candidate-corpus-upload.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {reinstallNamedNestedHosts} from "./lib/repaired-portable-nested-installs.mjs";
import {historicalNestedReceipt} from "./lib/repaired-portable-nested-observations.mjs";
const [checkout,route,mode,dest,...extra]=process.argv.slice(2);assert.ok(dest&&!extra.length&&["ordinary","reviewed"].includes(route)&&["full","result-only"].includes(mode));
const raw=await readFile(new URL("../docs/evidence/candidate-226b7fe8/portable-nested-records.json",import.meta.url));
assert.equal(sha256(raw),historicalNestedReceipt);
const previous=JSON.parse(raw),row=previous.routes.find(r=>r.route===route&&r.mode===mode),pin=previous.hosted.uploads[route+"-"+mode];
const cwd=await realpath(checkout),a=JSON.parse(corpusApi("artifacts/"+pin.id));assert.deepEqual([a.id,a.workflow_run.id,a.expired,a.size_in_bytes,a.digest],[pin.id,previous.hosted.run,false,pin.bytes,pin.digest]);
const local=await withBoundedCandidateArchive(a,null,205,async root=>{
	assert.equal(sha256(await readFile(join(root,"comparison.json"))),row.comparison);
	return reinstallNamedNestedHosts({cwd,root,row,control: true});
});
await writeFile(dest,canonicalJson({scope: "historical-nested-by-name-control",product: previous.candidate,route,mode,parent: sha256(raw),upload: pin.id,local}),{flag: "wx"});
console.log(route+" "+mode+": historical pip, RubyGems and Cargo installs passed; no repaired release credit");
