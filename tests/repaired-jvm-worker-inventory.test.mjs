/** @file Keep six real, independent publisher calls distinct from the separate JVM installations. */
import assert from "node:assert/strict";
import test from "node:test";
import {readFile} from "node:fs/promises";
import {canonicalJson} from "../src/capsule/node.mjs";
import {repairedJvmWorkerBuildReceipt} from "../scripts/lib/repaired-jvm-worker-inventory.mjs";
const raw=p=>readFile(new URL("../docs/evidence/"+p+".json",import.meta.url));
test("repaired Maven worker publications match all original JARs and POMs and retain six genuine build identities",async()=>{
	const previous=await raw("candidate-226b7fe8/jvm-workers"),bytes=await raw("package-repair-f3376a0/jvm-worker-builds");
	const r=repairedJvmWorkerBuildReceipt(previous,bytes);assert.equal(Object.keys(r.packs).length,3);assert.notEqual(r.packs.peer.component,r.packs.ordinary.component);
	assert.throws(()=>repairedJvmWorkerBuildReceipt(previous,previous));
	const bad=structuredClone(r);bad.passes[1].builds=bad.passes[0].builds;assert.throws(()=>repairedJvmWorkerBuildReceipt(previous,canonicalJson(bad)));
});
