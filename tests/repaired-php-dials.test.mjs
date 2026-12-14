/** @file Source-only Dials regressions do not qualify an installed release. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {dialsSites,dialsRoutes} from "../scripts/lib/candidate-dials.mjs";
import {phpDialsPins,phpDialsBuildOptions} from "../scripts/lib/repaired-php-dials.mjs";
test("PHP's reviewed iterator contract has all three effects and no managed TicketPulls resource",()=>{
	const raw=readFileSync(new URL("./fixtures/candidate-php-immediate/Dials.binding-ir.json",import.meta.url)),ir=JSON.parse(raw);
	assert.equal(raw.toString(),canonicalJson(ir));assert.equal(sha256(raw),phpDialsPins.review);
	assert.deepEqual(dialsSites(ir,"php-native").map(p=>p.effect),["BaseIO","EIO","IO"]);assert.deepEqual(ir.types,[]);
	assert.equal(ir.declarations.some(d=>d.source.declaration.startsWith("TicketPulls.")),false);
});
test("native PHP iterator builds receive the actual captured Lake snapshot; absent and stale snapshots fail",()=>{
	for(const route of dialsRoutes){
		const lakeSnapshot={sha256:phpDialsPins[route].snapshot},prepared={projectRoot:"/synthetic-source",lakeSnapshot},options=phpDialsBuildOptions(prepared,route,"/synthetic-output");
		assert.equal(options.lakeSnapshot,lakeSnapshot);assert.deepEqual(options.cache,{policy:"off",directory:null});assert.deepEqual(options.targets,["php-native"]);
		assert.throws(()=>phpDialsBuildOptions({projectRoot:prepared.projectRoot},route,"/synthetic-output"));
		assert.throws(()=>phpDialsBuildOptions({...prepared,lakeSnapshot:{sha256:"0".repeat(64)}},route,"/synthetic-output"));
	}
});
