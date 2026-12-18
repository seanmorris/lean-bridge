/** @file A parent build or browser-only report does not establish a component-only downstream installation. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {sha256,canonicalJson} from "../src/capsule/node.mjs";
import {repairedNamedReceiptPositions} from "../scripts/lib/repaired-npm-client-observations.mjs";

test("the named npm receipt joins six releases across five distinct profiles",async()=>{
	const file=name=>readFile(new URL("../docs/evidence/package-repair-f3376a0/npm-"+name+"-corpus.json",import.meta.url));
	const [parent,raw]=await Promise.all([file("original"),file("named")]);assert.equal(sha256(raw),"319b77ca120be3c7c3478aa476d94dc3277eb3a1a51fc366965aa6e64b845e17");
	const r=JSON.parse(raw),ids=repairedNamedReceiptPositions(parent,r);
	for(const p of ["browser-javascript","browser-react","browser-worker","node-javascript","node-typescript"])assert.equal(ids.filter(id=>id.startsWith(p+"/")).length,266);
	assert.throws(()=>repairedNamedReceiptPositions(parent,JSON.parse(parent)));assert.throws(()=>repairedNamedReceiptPositions(raw,r));
	const key=Object.keys(r.local)[0];
	for(const mutate of [
		v=>{v.hosted.log=v.namedSha256;}
		, v=>{v.hosted.upload--;}
		, v=>{delete v.local[key]["node-typescript"];}
		, v=>{v.local[key]["node-javascript"].comparison=v.namedSha256;}
		, v=>{delete v.named.rows[0].calls.browsers.plain.relocated.firefox.observations.worker;}
		, v=>{v.named.rows[0].calls.profiles["node-javascript"].resolved.direct["@lean-bridge/runtime"]="1.0.0";}
		, v=>v.positions.pop()
	]){
		const bad=structuredClone(r);mutate(bad);bad.namedSha256=sha256(canonicalJson(bad.named));assert.throws(()=>repairedNamedReceiptPositions(parent,bad));
	}
});
