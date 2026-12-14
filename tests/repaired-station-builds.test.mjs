/** @file Source-only Station regressions cannot substitute for installed release evidence. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {stationFieldSites} from "../scripts/lib/candidate-station-fields.mjs";
import {stationBuildPins,stationBuildOptions,stationRoutes} from "../scripts/lib/repaired-station-builds.mjs";
test("PHP and Ruby freeze independent reviewed field layouts and application-owned object identities",()=>{
	for(const lane of ["php","ruby"]){const raw=readFileSync(new URL("./fixtures/candidate-station-fields/"+lane+".binding-ir.json",import.meta.url)),ir=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(ir));assert.equal(sha256(raw),stationBuildPins[lane].reviewed.ir);assert.equal(stationFieldSites(lane,ir).position,"field");
		const wrong=structuredClone(ir);wrong.types.find(t=>t.id==="lean:Station.Panel").fields.reverse();assert.throws(()=>stationFieldSites(lane,wrong));}
});
test("all four Station author routes pass the actual Lake snapshot into the native compiler",()=>{
	for(const lane of ["php","ruby"])for(const route of stationRoutes){const lakeSnapshot={sha256:stationBuildPins[lane][route].snapshot},prepared={projectRoot:"/synthetic-source",lakeSnapshot},options=stationBuildOptions(prepared,lane,route,"/synthetic-output");assert.equal(options.lakeSnapshot,lakeSnapshot);assert.deepEqual(options.cache,{policy:"off",directory:null});
		assert.throws(()=>stationBuildOptions({projectRoot:prepared.projectRoot},lane,route,"/synthetic-output"));assert.throws(()=>stationBuildOptions({...prepared,lakeSnapshot:{sha256:"0".repeat(64)}},lane,route,"/synthetic-output"));}
});
