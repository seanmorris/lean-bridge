/** @file Source-only Dials regressions do not qualify an installed release. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {dialsSites,dialsRoutes} from "../scripts/lib/candidate-dials.mjs";
import {phpDialsPins,phpDialsBuildOptions} from "../scripts/lib/repaired-php-dials.mjs";
import {checkStockPhpDials} from "../scripts/lib/stock-php-dials.mjs";
import {phpDialsBoundary} from "../scripts/lib/candidate-php-immediate-install.mjs";
test("PHP's reviewed iterator contract has all three effects and no managed TicketPulls resource",()=>{
	const raw=readFileSync(new URL("./fixtures/candidate-php-immediate/Dials.binding-ir.json",import.meta.url)),ir=JSON.parse(raw);
	assert.equal(raw.toString(),canonicalJson(ir));assert.equal(sha256(raw),phpDialsPins.review);
	assert.deepEqual(dialsSites(ir,"php-native").map(p=>p.effect),["BaseIO","EIO","IO"]);assert.deepEqual(ir.types,[]);
	assert.equal(ir.declarations.some(d=>d.source.declaration.startsWith("TicketPulls.")),false);
});
test("offline PHP iterator observations require actual outputs, finalizers, public-name resolution and both placements",()=>{
	const inputs={client: Buffer.from("synthetic original"),boundary: Buffer.from("synthetic boundary")},opened={libraries: {"libtest.so": sha256("library")},publicApi: sha256("API"),inner: sha256("receipt")};
	const expected=Object.fromEntries(["iterate","shutdown","boundary"].map(mode=>[mode,{source: sha256(mode==="boundary"?inputs.boundary:inputs.client),stdout: mode==="boundary"?JSON.stringify(phpDialsBoundary)+"\n":"",state: "closed",libraries: opened.libraries,api: opened.publicApi,receipt: opened.inner}]));
	const stock={php: "8.3.6",phpSha256: sha256("PHP"),composerSha256: sha256("Composer"),direct: {"example/dials": "1.0.0"},resolved: {"brick/math": "1.0.0","example/dials": "1.0.0"},observations: {installed: expected,relocated: structuredClone(expected)}};
	checkStockPhpDials(stock,opened,inputs);
	for(const change of [s=>{delete s.observations.relocated;},s=>{delete s.observations.installed.shutdown;},s=>{s.observations.relocated.iterate.state="open";},s=>{s.observations.installed.boundary.stdout="";},s=>{s.observations.relocated.iterate.source="0".repeat(64);},s=>{s.observations.installed.iterate.libraries={};},s=>{s.direct["brick/math"]="1.0.0";},s=>{s.observations.relocated.shutdown.receipt="0".repeat(64);}])
{
		const other=structuredClone(stock);change(other);assert.throws(()=>checkStockPhpDials(other,opened,inputs));
}
});
test("native PHP iterator builds receive the actual captured Lake snapshot; absent and stale snapshots fail",()=>{
	for(const route of dialsRoutes)
{
		const lakeSnapshot={sha256: phpDialsPins[route].snapshot},prepared={projectRoot: "/synthetic-source",lakeSnapshot},options=phpDialsBuildOptions(prepared,route,"/synthetic-output");
		assert.equal(options.lakeSnapshot,lakeSnapshot);assert.deepEqual(options.cache,{policy: "off",directory: null});assert.deepEqual(options.targets,["php-native"]);
		assert.throws(()=>phpDialsBuildOptions({projectRoot: prepared.projectRoot},route,"/synthetic-output"));
		assert.throws(()=>phpDialsBuildOptions({...prepared,lakeSnapshot: {sha256: "0".repeat(64)}},route,"/synthetic-output"));
}
});
