import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {sha256} from "../src/capsule/node.mjs";
import {ownedMavenPositions} from "../scripts/lib/candidate-owned-maven-positions.mjs";
import {workshopPackageProduct} from "../scripts/lib/workshop-package-repair.mjs";
import {checkOwnedMavenInstalls} from "../scripts/lib/repaired-owned-maven-installs.mjs";
const previous=await readFile(new URL("../docs/evidence/candidate-226b7fe8/owned-maven.json",import.meta.url));
test("original ownership positions cannot be relabeled as repaired Java/Kotlin releases",()=>{
	assert.equal(sha256(previous),"b4ebc5ab8c7086f1cebb96a5e74f0cfcd0c898055e18a97c43d108d777a9f8c9");
	const row=JSON.parse(previous);assert.equal(new Set(ownedMavenPositions(row)).size,20);
	assert.throws(()=>ownedMavenPositions(row,workshopPackageProduct));
	for(const change of [r=>{r.candidate=workshopPackageProduct;},r=>{r.sites.candidate=workshopPackageProduct;},r=>{r.observations[0].producerCommit=workshopPackageProduct;}])
	{const copy=structuredClone(row);change(copy);assert.throws(()=>ownedMavenPositions(copy));}
	assert.throws(()=>checkOwnedMavenInstalls(previous,{scope:"historical-stock-owned-maven",candidate:row.candidate,parent:sha256(previous),installs:[]},false));
});
