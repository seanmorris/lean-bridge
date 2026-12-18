/** @file Preserve full independent scalar Subtype source contracts and require real cold-build captures before future installed credit. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {zendSubtypePins} from "../scripts/lib/candidate-zend-subtype.mjs";
import {zendSubtypeKeys} from "../scripts/lib/candidate-zend-subtype-cells.mjs";
import {zendSubtypeInputPins,zendSubtypeInputHash,zendSubtypeCodeTree,zendSubtypeRuntime} from "../scripts/lib/repaired-zend-subtype-build.mjs";
const pin=zendSubtypeInputPins(),oldRaw=readFileSync(new URL("../docs/evidence/candidate-226b7fe8/zend-subtype.json",import.meta.url)),old=JSON.parse(oldRaw);
test("all nineteen actual source inputs and both ordinary/reviewed authors retain the independent original scalar contract",()=>{
	assert.equal(sha256(oldRaw),"cb002de04f4d3196b81bae2e87049c7f4ebea99dd26300507e3a6b94d3b447b0");assert.equal(zendSubtypeKeys(old).length,4);assert.equal(Object.keys(pin.sources).length,19);assert.deepEqual(pin.sources,old.routes["ordinary-source"].group.sources);assert.equal(sha256(canonicalJson(pin.sources)),zendSubtypePins.sources);assert.equal(pin.review,zendSubtypePins.reviewSha);for(const route of ["ordinary-source","reviewed-ir"])
	{
		assert.equal(pin.authors[route].tree,zendSubtypePins.trees[route]);assert.equal(pin.authors[route].review,route==="reviewed-ir"?zendSubtypePins.reviewSha:null);assert.equal(old.routes[route].packages.zend.runtime,zendSubtypeRuntime);for(const h of [pin.authors[route].configuration,pin.authors[route].snapshot])assert.match(h,/^[a-f0-9]{64}$/u);const trials=old.routes[route].trials;assert.equal(Object.keys(trials.first.release.contract).length,12);assert.deepEqual(trials.first.release.contract,trials.second.release.contract);
	}for(const h of [zendSubtypeInputHash,zendSubtypeCodeTree,zendSubtypeRuntime])assert.match(h,/^[a-f0-9]{64}$/u);
});
test("the producer forwards real dependency objects and retains both full actual compiler results before validation or cleanup",()=>{
	const source=readFileSync(new URL("../scripts/run-repaired-zend-subtype-builds.mjs",import.meta.url),"utf8"),checker=readFileSync(new URL("../scripts/lib/repaired-zend-subtype-build.mjs",import.meta.url),"utf8");assert.ok(source.includes('assert.equal(process.env.GITHUB_ACTIONS,"true"'));assert.ok(source.includes('join(process.env.GITHUB_WORKSPACE,"candidate")'));assert.ok(source.includes('lakeSnapshot: p.lakeSnapshot'));assert.ok(source.includes('cache: {policy: "off",directory: null}'));assert.ok(source.indexOf('await save(join(dir,"data.json"),data)')<source.indexOf('capture=await captureZendSubtypeBuild'));assert.ok(source.includes('await save(join(dir,"returned.json"),built)'));assert.ok(source.includes('await retainPackageSetEvidence(options.outputRoot,join(dir,"handoff"))'));assert.ok(source.includes('join(dir,"diagnostic-handoff")'));assert.ok(source.includes('assert.equal(roots.size,8)'));assert.ok(checker.includes('assert.equal(options.lakeSnapshot?.sha256,pin.snapshot)'));assert.ok(checker.includes('zendSubtypeDeclarations(model.bindingIr,inputs.refinements)'));assert.ok(checker.includes('checkShippedZendSubtypeModel(model,sites,inputs,route)'));
});
test("the scoped scalar producer restores only its authenticated runtime and retains both authors even on validation failures",()=>{
	const workflow=readFileSync(new URL("../.github/workflows/repaired-zend-subtype.yml",import.meta.url),"utf8");assert.equal((workflow.match(/if: \$\{\{ always\(\) \}\}/gu)??[]).length,2);assert.ok(workflow.includes("actions/artifacts/16179572744/zip"));assert.ok(workflow.includes("Capture four complete uncached scalar Subtype builds"));assert.ok(workflow.includes("!/docs/evidence/"));assert.doesNotMatch(workflow,/--owners|stock-callbacks|fin-ordinary/u);
});
