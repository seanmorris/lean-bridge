/** @file Historical nested archives and valid result-only calls cannot stand in for the repaired public packages. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {sha256} from "../src/capsule/node.mjs";
import {portableNestedVerifier,repairedNestedJob,repairedNestedVerifier} from "../scripts/lib/candidate-portable-nested-replay.mjs";
import {compareRepairedNestedDeliveries,historicalNestedReceipt} from "../scripts/lib/repaired-portable-nested-observations.mjs";
import {workshopPackageProduct} from "../scripts/lib/workshop-package-repair.mjs";
const raw=readFileSync(new URL("../docs/evidence/candidate-226b7fe8/portable-nested-records.json",import.meta.url));
test("the four known-good historical releases cannot be renamed as repaired by-name installs",()=>{
	const r=JSON.parse(raw);assert.equal(sha256(raw),historicalNestedReceipt);assert.equal(r.verifier,portableNestedVerifier);
	assert.throws(()=>compareRepairedNestedDeliveries(raw,r));
	Object.assign(r,{candidate: workshopPackageProduct,scope: "reinstalled-named-repaired-portable-nested",verifier: repairedNestedVerifier});
	assert.throws(()=>compareRepairedNestedDeliveries(raw,r));
	[r.hosted.run,r.hosted.job]=repairedNestedJob;assert.throws(()=>compareRepairedNestedDeliveries(raw,r));
	const a=r.hosted.uploads;[a["ordinary-full"],a["reviewed-full"]]=[a["reviewed-full"],a["ordinary-full"]];
	assert.throws(()=>compareRepairedNestedDeliveries(raw,r));assert.throws(()=>compareRepairedNestedDeliveries(Buffer.from("{}"),r));
});
