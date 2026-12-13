import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {originalPacketControl,checkPacketApplications} from "../scripts/lib/repaired-packet-installs.mjs";
const base=new URL("../docs/evidence/package-repair-f3376a0/",import.meta.url),old=originalPacketControl(await readFile(new URL("../candidate-226b7fe8/portable-packet-fields.json",base)));
const ctl=JSON.parse(await readFile(new URL("packet-aliases-control.json",base))),check=c=>checkPacketApplications("aliases",c,old);
test("the earlier alias fields survive clean named resolution and relocation in all four downstream runtimes",()=>{
	assert.equal(sha256(canonicalJson(ctl)),"bd72d3cc989ca766123e0c70d53e124d45313033cb69aba14254760ad443191a");check(ctl);
});
test("the controls reject substituted packages, a missing Python floor, a generic Rust error, and a caller that breaks after moving",()=>{
	for(const edit of [
		c=>c.routes.pop(),c=>c.routes[1].origin.upload=c.routes[0].origin.upload,
		c=>c.routes[0].applications[0].trials.pop(),c=>c.routes[0].applications[1].identities[0].sha256="0".repeat(64),
		c=>c.routes[0].applications[0].trials[0].resolution.requested=["other==1.0.0"],
		c=>c.routes[0].applications[1].trials[0].observations[1].outputs=["ok"],
		c=>c.routes[1].applications[2].trials[0].probes.errors[0].code="E0432",
		c=>c.routes[1].applications[2].trials[0].resolution.selected["aliases-api-1.0.0"]="0".repeat(64),
		c=>c.routes[0].receipt.packages[0].artifacts[0].bytes--
	]){
		const bad=structuredClone(ctl);edit(bad);assert.throws(()=>check(bad),undefined,String(edit));
	}
});
