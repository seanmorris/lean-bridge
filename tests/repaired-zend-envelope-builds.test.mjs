/** @file Preserve the complete recursive wasm32 author and real cold-build capture contract without treating compiler-only work as installed acceptance. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {zendEnvelopeHistory} from "../scripts/lib/candidate-zend-envelope-inputs.mjs";
import {zendEnvelopeInputPins,zendEnvelopeInputHash,zendEnvelopeCodeTree,zendEnvelopeRuntime} from "../scripts/lib/repaired-zend-envelope-build.mjs";
const read=path=>readFileSync(new URL("../"+path,import.meta.url)),pin=zendEnvelopeInputPins(),history=zendEnvelopeHistory();
test("both complete source/dependency captures match the independently accepted eighteen-export recursive author",()=>{
	assert.equal(Object.keys(pin.sources).length,13);for(const route of ["ordinary-source","reviewed-ir"])
	{
		assert.equal(pin.authors[route].tree,history.routes[route].tree);assert.equal(pin.sources["generated:Recursive.lean"],history.routes[route].source);assert.equal(pin.authors[route].review,route==="reviewed-ir"?pin.review:null);assert.equal(history.routes[route].runtime,zendEnvelopeRuntime);for(const name of ["configuration","snapshot"])assert.match(pin.authors[route][name],/^[a-f0-9]{64}$/u);
	}for(const h of [zendEnvelopeInputHash,zendEnvelopeCodeTree,zendEnvelopeRuntime])assert.match(h,/^[a-f0-9]{64}$/u);
});
test("the full proposed model checker passed all four actual authenticated original cold models before another compiler run",()=>{
	const raw=read("docs/evidence/package-repair-f3376a0/zend-envelope-original-model-audit.json"),v=JSON.parse(raw);assert.equal(sha256(raw),"f24f26a5f08cea9b1ab2f1711a734f67cca650707a7005dc713974a62a7bdef1");assert.equal(raw.toString(),canonicalJson(v));assert.equal(v.scope,"original-full-envelope-model-preaudit-not-installed-credit");assert.equal(v.models.length,4);assert.equal(new Set(v.models.map(m=>m.pass+"/"+m.route)).size,4);for(const row of v.models)
	{assert.equal(row.model,history.routes[row.route].model);assert.equal(row.contract.sites.length,1);assert.equal(row.contract.sites[0].record,"lean:Recursive.Envelope");assert.equal(row.contract.sites[0].member,"tree");assert.match(row.contract.symbol,/_lean$/u);}
});
test("the producer forwards actual Lake objects and preserves full real data/return/both handoffs before later checks or cleanup",()=>{
	const source=read("scripts/run-repaired-zend-envelope-builds.mjs").toString(),checker=read("scripts/lib/repaired-zend-envelope-build.mjs").toString();for(const text of ['assert.equal(process.env.GITHUB_ACTIONS,"true"','join(process.env.GITHUB_WORKSPACE,"candidate")','lakeSnapshot: p.lakeSnapshot','cache: {policy: "off",directory: null}','await save(join(dir,"returned.json"),built)','await retainPackageSetEvidence(options.outputRoot,join(dir,"handoff"))','join(dir,"diagnostic-handoff")','assert.equal(roots.size,8)'])assert.ok(source.includes(text),text);assert.ok(source.indexOf('await save(join(dir,"data.json"),data)')<source.indexOf('capture=await captureZendEnvelopeBuild'));assert.ok(checker.includes('assert.equal(options.lakeSnapshot?.sha256,pin.snapshot)'));assert.ok(checker.includes('join(author,"reviewed.binding-ir.json")'));assert.ok(checker.includes('model.copiedGraph.exports.filter'));assert.ok(checker.includes('inputs.review.declarations.map(d=>d.source.declaration)'));
});
test("the scoped producer includes its actual history input, correct runtime and both failure-safe uploads",()=>{
	const workflow=read(".github/workflows/repaired-zend-envelope.yml").toString();assert.ok(workflow.includes("/docs/evidence/candidate-226b7fe8/zend-envelope.json"));assert.ok(workflow.includes("actions/artifacts/16179572744/zip"));assert.equal((workflow.match(/if: \$\{\{ always\(\) \}\}/gu)??[]).length,2);assert.ok(workflow.includes("Capture four complete uncached recursive Envelope builds"));assert.ok(workflow.includes("!/docs/evidence/"));assert.doesNotMatch(workflow,/--owners|direct-subtype|scalar Subtype/u);
});
