/** @file Check complete real Ticket author/model evidence and hosted-only cold-build capture without granting installed credit. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {leasedClosureFieldReviewedIr} from "./helpers/owned-aggregate-fixture.mjs";
import {checkTicketExchangePositions} from "./helpers/staged-quote-project.mjs";
import {zendTicketHistory,zendTicketRoutes} from "../scripts/lib/candidate-zend-ticket-inputs.mjs";
import {zendTicketInputPins,zendTicketInputHash,zendTicketCodeTree,zendTicketRuntime,checkZendTicketModel} from "../scripts/lib/repaired-zend-ticket-build.mjs";
const read=path=>readFileSync(new URL("../"+path,import.meta.url)),pin=zendTicketInputPins(),history=zendTicketHistory(),raw=read("docs/evidence/package-repair-f3376a0/zend-ticket-original-model-audit.json"),audit=JSON.parse(raw),review=leasedClosureFieldReviewedIr({staged: true,ticketExchange: true}),inputs={review,reviewRaw: canonicalJson(review),checkPositions: checkTicketExchangePositions};
test("original and repaired captures preserve every source, all ten exports and both original complete configurations",()=>{
	const oldRaw=read("tests/fixtures/repaired-zend-ticket/control-inputs.json"),old=JSON.parse(oldRaw);assert.equal(sha256(oldRaw),"bae0cc99317ee8cc5e498c238b234fface02f95e8daaf221b0ca88709726be24");assert.equal(oldRaw.toString(),canonicalJson(old));assert.deepEqual(old.authors,pin.authors);assert.deepEqual(old.sources,pin.sources);assert.equal(Object.keys(pin.sources).length,13);assert.equal(pin.authors.ordinary.config.exports.length,10);assert.equal(review.declarations.length,10);assert.equal(pin.authors.reviewed.config.exports,undefined);assert.equal(sha256(inputs.reviewRaw),pin.review);for(const route of zendTicketRoutes)
	{
		const a=pin.authors[route],h=history.routes[route];assert.deepEqual([a.tree,a.files["Owned.lean"],a.review],[h.tree,h.source,h.review]);assert.equal(sha256(canonicalJson(a.config)),a.configuration);assert.equal(h.runtime,zendTicketRuntime);assert.equal(a.files["api.binding-ir.json"]??null,a.review);assert.match(a.snapshot,/^[a-f0-9]{64}$/u);
	}for(const h of [zendTicketInputHash,zendTicketCodeTree,zendTicketRuntime])assert.match(h,/^[a-f0-9]{64}$/u);
});
test("the proposed verifier checks all four authenticated complete original models before any repaired compiler run",()=>{
	assert.equal(sha256(raw),"28f5e00bbcae70afa1a7077b30b4a8f2be390e04b9062cc3b57a368d38b0dca3");assert.equal(raw.toString(),canonicalJson(audit));assert.equal(audit.scope,"original-full-ticket-model-preaudit-not-installed-credit");assert.equal(audit.models.length,4);assert.equal(new Set(audit.models.map(m=>m.pass+"/"+m.route)).size,4);for(const row of audit.models)
	{
		const {model,component,metadata}=row.documents,h=history.routes[row.route];assert.deepEqual([row.model,sha256(canonicalJson(model)),row.receipt],[h.model,h.model,h.receipt]);assert.deepEqual(row.project,pin.authors[row.route].files);assert.deepEqual(checkZendTicketModel(model,row.route,inputs),row.contract);assert.equal(component.metadataSha256,sha256(canonicalJson(metadata)));assert.equal(row.contract.resource,"lean:Owned.Ticket");assert.deepEqual([row.contract.parameter.ownership,row.contract.parameter.lifetime.scope,row.contract.result.ownership,row.contract.result.lifetime.scope],["borrow","call","lease","explicit"]);
	}
});
for(const [name,mutate]of Object.entries({
	"narrowed export selection": m=>{m.exports.pop();}
	, "lost callback effect": m=>{m.bindingIr.declarations.find(d=>d.source.declaration==="Owned.exchangeTicket").effects.pop();}
	, "changed callback result ownership": m=>{m.bindingIr.types.find(t=>t.id===audit.models[0].contract.callback).callable.result.ownership="borrow";}
	, "changed source": m=>{m.sourceIdentity.modules[0].source.sha256="0".repeat(64);}
	, "copied transport substitution": m=>{delete m.ownedGraph;m.copiedGraph={};}
	, "schema-three hash substitution": m=>{m.bindingIr.schemaVersion=3;}
}))test("complete actual Ticket model rejects "+name,()=>{
	const row=audit.models[0],model=structuredClone(row.documents.model);mutate(model);assert.throws(()=>checkZendTicketModel(model,row.route,inputs));
});
test("the hosted producer forwards actual Lake objects, disables caches and retains full returns and failure handoffs",()=>{
	const source=read("scripts/run-repaired-zend-ticket-builds.mjs").toString(),checker=read("scripts/lib/repaired-zend-ticket-build.mjs").toString();for(const text of ['assert.equal(process.env.GITHUB_ACTIONS,"true"','join(process.env.GITHUB_WORKSPACE,"candidate")','lakeSnapshot: p.lakeSnapshot','cache: {policy: "off",directory: null}','await save(join(dir,"returned.json"),built)','await retainPackageSetEvidence(options.outputRoot,join(dir,"handoff"))','join(dir,"diagnostic-handoff")','assert.equal(roots.size,8)'])assert.ok(source.includes(text),text);assert.ok(source.indexOf('await save(join(dir,"data.json"),data)')<source.indexOf('capture=await captureZendTicketBuild'));assert.ok(checker.includes('assert.equal(options.lakeSnapshot?.sha256,pin.snapshot)'));assert.ok(checker.includes('join(author,"api.binding-ir.json")'));assert.ok(checker.includes("generateOwnedPhpWasmLeanAdapters(model)"));assert.doesNotMatch(checker,/hashBindingIr\(/u);
});
test("the exact sparse workflow includes schemas, frozen history, the correct runtime and both always-upload captures",()=>{
	const workflow=read(".github/workflows/repaired-zend-ticket.yml").toString();assert.ok(workflow.includes("/schema/"));assert.ok(workflow.includes("/docs/evidence/candidate-226b7fe8/zend-ticket.json"));assert.ok(workflow.includes("actions/artifacts/16179572744/zip"));assert.equal((workflow.match(/if: \$\{\{ always\(\) \}\}/gu)??[]).length,2);assert.ok(workflow.includes("Capture four complete uncached owned Ticket builds"));assert.ok(workflow.includes("!/docs/evidence/"));assert.doesNotMatch(workflow,/envelope|gauge|--owners/u);
});
