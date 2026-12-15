/** @file Source-only Station regressions cannot substitute for installed release evidence. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {stationFieldSites} from "../scripts/lib/candidate-station-fields.mjs";
import {stationLanes} from "../scripts/lib/candidate-station-fields.mjs";
import {stationBuildPins,stationBuildOptions,stationRoutes} from "../scripts/lib/repaired-station-builds.mjs";
import {checkStockStationPhp,checkStockStationRuby,stockStationImage} from "../scripts/lib/stock-station-install.mjs";
import {composerSignatureImage} from "../scripts/lib/stock-composer-signature-callers.mjs";
test("PHP and Ruby freeze independent reviewed field layouts and application-owned object identities",()=>{
	for(const lane of ["php","ruby"])
{const raw=readFileSync(new URL("./fixtures/candidate-station-fields/"+lane+".binding-ir.json",import.meta.url)),ir=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(ir));assert.equal(sha256(raw),stationBuildPins[lane].reviewed.ir);assert.equal(stationFieldSites(lane,ir).position,"field");
		const wrong=structuredClone(ir);wrong.types.find(t=>t.id==="lean:Station.Panel").fields.reverse();assert.throws(()=>stationFieldSites(lane,wrong));}
});
test("stock field validators reject a missing placement, caller, loaded provider or changed observable result",()=>{
	const old=JSON.parse(readFileSync(new URL("../docs/evidence/candidate-226b7fe8/station-fields.json",import.meta.url))),client=Buffer.from("synthetic caller"),hex=sha256("synthetic tool");
	for(const lane of ["php","ruby"])
{
		const facts=old.records[lane].facts.ordinary,opened={facts},checker=lane==="php"?checkStockStationPhp:checkStockStationRuby;
		const libraries=lane==="php"?Object.fromEntries(Object.entries(facts.libs).map(([p,id])=>[p.split("/").at(-1),id.sha256])):facts.libs;
		const expected={stdout: stationLanes[lane].output+"\n",caller: sha256(client),libraries,api: facts.api,receipt: facts.manifest};
		const stock=lane==="php"?{image: composerSignatureImage,php: "8.3.6",phpSha256: hex,composerSha256: hex,direct: {"lean-bridge/workshop": "1.0.0"},resolved: {"brick/math": "1.0.0","lean-bridge/workshop": "1.0.0"}}:{image: stockStationImage,archive: facts.archive.sha256,gemSpec: facts.gemSpec,version: "ruby 3.3.12 (synthetic unit fixture)",ruby: hex,gem: hex};
		stock.observations={installed: expected,relocated: structuredClone(expected)};checker(stock,opened,client);
		for(const change of [s=>{delete s.observations.relocated;},s=>{s.observations.installed.stdout="";},s=>{s.observations.relocated.libraries={};},s=>{s.observations.installed.caller="0".repeat(64);},s=>{s.observations.relocated.api="0".repeat(64);},s=>{s.image="sha256:"+"0".repeat(64);}])
{const other=structuredClone(stock);change(other);assert.throws(()=>checker(other,opened,client));}
}
});
test("all four Station author routes pass the actual Lake snapshot into the native compiler",()=>{
	for(const lane of ["php","ruby"])for(const route of stationRoutes)
{const lakeSnapshot={sha256: stationBuildPins[lane][route].snapshot},prepared={projectRoot: "/synthetic-source",lakeSnapshot},options=stationBuildOptions(prepared,lane,route,"/synthetic-output");assert.equal(options.lakeSnapshot,lakeSnapshot);assert.deepEqual(options.cache,{policy: "off",directory: null});
		assert.throws(()=>stationBuildOptions({projectRoot: prepared.projectRoot},lane,route,"/synthetic-output"));assert.throws(()=>stationBuildOptions({...prepared,lakeSnapshot: {sha256: "0".repeat(64)}},lane,route,"/synthetic-output"));}
});
