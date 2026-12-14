/** @file Preserve real wasm32 callback source/review/field contracts and require genuine compiler captures before later stock acceptance. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {workshopPackageProduct as product} from "../scripts/lib/workshop-package-repair.mjs";
import {zendCallbackInstallSources,zendCallbackPins} from "../scripts/lib/candidate-zend-refined-callbacks.mjs";
import {zendCallbackBoundary} from "../scripts/lib/candidate-zend-callback-clients.mjs";
import {verifyZendCallbackSuite} from "../scripts/lib/candidate-zend-callback-cells.mjs";
import {zendCallbackInputPins,zendCallbackInputsHash,zendCallbackSourceRecipes,zendCallbackCodeTree,zendCallbackRuntime} from "../scripts/lib/repaired-zend-callback-build.mjs";
const hash=v=>sha256(canonicalJson(v));
test("both inspected full source inventories match independently accepted original callback receipts and reviewed trees",()=>{
	const raw=readFileSync(new URL("./fixtures/repaired-zend-callbacks/inputs.json",import.meta.url)),pins=zendCallbackInputPins(),verification=JSON.parse(readFileSync(new URL("../docs/evidence/candidate-226b7fe8/zend-callback-reinstall.json",import.meta.url)));assert.equal(sha256(raw),zendCallbackInputsHash);assert.equal(raw.toString(),canonicalJson(JSON.parse(raw)));for(const suite of ["fin","subtype"])
	{
		const oldRaw=readFileSync(new URL("../docs/evidence/candidate-226b7fe8/zend-callback-"+suite+".json",import.meta.url)),old=JSON.parse(oldRaw),pin=pins[suite];assert.equal(sha256(oldRaw),verification.receipts[suite]);assert.equal(verifyZendCallbackSuite(old,suite).length,4);assert.deepEqual(pin.sources,old.routes["ordinary-source"].group.sources);assert.equal(hash(pin.sources),zendCallbackInstallSources[suite]);assert.equal(pin.review,zendCallbackPins[suite].review);assert.equal(hash({product,codeTree: zendCallbackCodeTree,inputs: zendCallbackInputsHash,suite,files: pin.sources,review: pin.review}),zendCallbackSourceRecipes[suite]);for(const route of ["ordinary-source","reviewed-ir"])
		{assert.equal(pin.authors[route].tree,zendCallbackPins[suite].trees[route]);assert.equal(pin.authors[route].review,route==="reviewed-ir"?pin.review:null);for(const h of [pin.authors[route].configuration,pin.authors[route].snapshot])assert.match(h,/^[a-f0-9]{64}$/u);assert.equal(old.hosted.tools.runtime,zendCallbackRuntime);}
	}
});
test("all unchanged original and directional-boundary programs keep their original source bytes",()=>{
	const pins=zendCallbackInputPins();for(const [suite,folder]of [["fin","reviewed-callback-fin-consumers"],["subtype","callback-subtype-consumers"]])
	{
		const original=readFileSync(new URL("./fixtures/"+folder+"/php-wasm.php",import.meta.url)),boundary=zendCallbackBoundary(suite,readFileSync(new URL("./fixtures/php-wasm-callback-entry/callback-"+suite+".php",import.meta.url)));assert.equal(sha256(original),pins[suite].sources["tests/fixtures/"+folder+"/php-wasm.php"]);assert.equal(sha256(boundary),pins[suite].sources["verifier:installed-boundary.php"]);
	}
});
test("producer forwards real Lake captures, records complete actual files/return and retains both package sets before private cleanup",()=>{
	const source=readFileSync(new URL("../scripts/run-repaired-zend-callback-builds.mjs",import.meta.url),"utf8"),checker=readFileSync(new URL("../scripts/lib/repaired-zend-callback-build.mjs",import.meta.url),"utf8");assert.ok(source.includes('assert.equal(process.env.GITHUB_ACTIONS,"true"'));assert.ok(source.includes('join(process.env.GITHUB_WORKSPACE,"candidate")'));assert.ok(source.includes('lakeSnapshot: p.lakeSnapshot'));assert.ok(source.includes('cache: {policy: "off",directory: null}'));assert.ok(source.indexOf('await save(join(dir,"data.json"),data)')<source.indexOf('capture=await captureZendCallbackBuild'));assert.ok(source.includes('await save(join(dir,"returned.json"),built)'));assert.ok(source.includes('await retainPackageSetEvidence(options.outputRoot,join(dir,"handoff"))'));assert.ok(source.includes('join(dir,"diagnostic-handoff")'));assert.ok(source.includes('assert.equal(roots.size,16)'));assert.ok(checker.includes('assert.equal(options.lakeSnapshot?.sha256,pin.snapshot)'));assert.ok(checker.includes('if(suite==="fin")checkZendTileFieldModel(model)'));
});
test("scoped hosted build restores only its pinned shared runtime and retains all four author groups on failure",()=>{
	const workflow=readFileSync(new URL("../.github/workflows/repaired-zend-callbacks.yml",import.meta.url),"utf8");assert.match(workflow,/CANDIDATE: f3376a057d6bef9e0a88ea157d7e21c4245dfcf9/u);assert.equal((workflow.match(/if: \$\{\{ always\(\) \}\}/gu)??[]).length,4);assert.ok(workflow.includes("actions/artifacts/16179572744/zip"));assert.doesNotMatch(workflow,/--owners/u);assert.ok(workflow.includes('!/docs/evidence/'));for(const h of [zendCallbackCodeTree,zendCallbackRuntime])assert.match(h,/^[a-f0-9]{64}$/u);
});
