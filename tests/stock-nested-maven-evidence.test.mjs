import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {checkStockNestedMavenRoutes,nestedMavenStockControl} from "../scripts/lib/stock-nested-maven-evidence.mjs";

test("nested-record Maven controls bind both actual clients, resolved closure and moved calls to each archive",async()=>{
	const b=await readFile(new URL("../docs/evidence/package-repair-f3376a0/nested-maven-stock-controls.json",import.meta.url)),v=JSON.parse(b);
	assert.equal(sha256(b),nestedMavenStockControl);assert.equal(b.toString(),canonicalJson(v));
	assert.deepEqual(await checkStockNestedMavenRoutes(v.routes,false),v.sites);
	assert.equal(v.sites.filter(k=>!k.includes("/fin/")).length,16);
	for(const edit of [
		r=>r.pop(),r=>r[1].hosted.upload=r[0].hosted.upload,r=>r[0].clients.kotlin.source=r[0].clients.java.source,
		r=>r[1].clients.java.resolution.direct.push("manual-runtime"),
		r=>r[0].clients.java.relocated="",r=>r[1].checked.callers.java.positions.push("checked-record/field")
	]){const wrong=structuredClone(v.routes);edit(wrong);await assert.rejects(checkStockNestedMavenRoutes(wrong,false));}
});
