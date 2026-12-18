/** @file Preserve the two historical by-name installation controls separately from repaired release coverage. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {directFinRoutes} from "./lib/candidate-direct-fin.mjs";
import {directPortable} from "./lib/candidate-direct-fin-portable.mjs";
import {checkDirectFinInstalls,directFinParent} from "./lib/repaired-portable-direct-fin.mjs";
const [dir,out,...extra]=process.argv.slice(2);assert.ok(dir&&out&&!extra.length);
const prior=await readFile(new URL("../docs/evidence/candidate-226b7fe8/portable-direct-fin.json",import.meta.url));
assert.equal(sha256(prior),directFinParent);const old=JSON.parse(prior),controls={};
for(const route of directFinRoutes)
{
	const raw=await readFile(join(dir,route+".json"),"utf8"),r=JSON.parse(raw),row=old.routes[route];assert.equal(raw,canonicalJson(r));
	assert.deepEqual([r.scope,r.parent,r.route,r.upload],["historical-stock-portable-direct-fin",directFinParent,route,old.hosted.uploads[route].id]);
	assert.deepEqual(Object.keys(r.runs).sort(),Object.keys(directPortable).sort());
	for(const [h,{target}] of Object.entries(directPortable))
		checkDirectFinInstalls(h,r.runs[h],row,{name: "native-fin",version: "1.0.0",artifacts: [row.release.archives[target]]},false);
	controls[route]=r;
}
const bytes=canonicalJson({scope: "historical-named-direct-fin-controls",controls});await writeFile(out,bytes,{flag: "wx"});console.log(sha256(bytes));
