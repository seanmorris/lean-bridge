/** @file Preserve the original 18-export recursive CPAN field contract and independently reviewed author. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {nativeRecursiveReviewedIr} from "./helpers/native-recursive-reviewed.mjs";
import {reviewedContractDifference} from "../src/analyze/reviewed-source.mjs";
import {envelopeSite,envelopePins,checkEnvelope} from "../scripts/lib/candidate-recursive-envelope.mjs";
import {verifyPerlEnvelopeReceipt} from "../scripts/lib/candidate-perl-envelope-receipt.mjs";
import {perlEnvelopeClient} from "../scripts/lib/candidate-perl-envelope-clients.mjs";
import {perlEnvelopePins} from "../scripts/lib/candidate-perl-envelope.mjs";
import {perlProofConfigs,perlProofModes} from "../scripts/lib/candidate-perl-proof.mjs";
import {repairedPacketSources} from "../scripts/lib/repaired-perl-packet-builds.mjs";
import {perlEnvelopeContracts,perlEnvelopeContractHash,perlEnvelopeAuthority,perlEnvelopeReview,perlEnvelopeOpenedPins} from "../scripts/lib/stock-perl-envelope.mjs";
import {perlEnvelopeRepairedFiles,perlEnvelopeCodeTree,perlEnvelopeRoutes} from "../scripts/lib/repaired-perl-envelope.mjs";
const raw=readFileSync(new URL("../docs/evidence/candidate-226b7fe8/perl-recursive-envelope.json",import.meta.url)),old=JSON.parse(raw),hash=v=>sha256(canonicalJson(v));
test("recursive field identities are derived from both independently accepted original full CPAN distributions",()=>{
	assert.equal(sha256(raw),perlEnvelopeAuthority);assert.equal(raw.toString(),canonicalJson(old));assert.deepEqual(verifyPerlEnvelopeReceipt(old),perlEnvelopeRoutes.map(r=>"perl/recursive/"+r+"/field"));const contracts=perlEnvelopeContracts();assert.equal(hash(contracts),perlEnvelopeContractHash);for(const route of perlEnvelopeRoutes)
	{
		const ref=old.records[route],pin=contracts.releases[route];assert.deepEqual(contracts.sources,ref.group.sources);assert.equal(hash(contracts.sources),perlEnvelopePins.sources);assert.deepEqual([pin.tree,pin.model,pin.binding,pin.receipt,pin.archives,pin.nativeRuntime,pin.perlRuntime],[ref.release.sourceTree,ref.release.model,ref.release.binding,ref.release.receipt,ref.release.archives,ref.packages.runtime.runtime,ref.packages.runtime.bindingRuntime]);assert.deepEqual(pin.manifests,Object.fromEntries(["component","runtime"].map(r=>[r,ref.packages[r].manifest])));for(const h of [pin.data,pin.component,pin.configuration,perlEnvelopeOpenedPins[route]])assert.match(h,/^[a-f0-9]{64}$/u);
	}assert.notEqual(contracts.releases["ordinary-source"].model,contracts.releases["reviewed-ir"].model);assert.deepEqual(perlEnvelopeRoutes.map(r=>contracts.releases[r].schema),[4,5]);
});
test("the restored review preserves all eighteen exports, the Envelope.tree field, mutually recursive types and the wide constructor",()=>{
	const review=perlEnvelopeReview();assert.equal(hash(review),envelopePins.review);assert.deepEqual(review,nativeRecursiveReviewedIr());assert.equal(review.declarations.length,18);assert.deepEqual(checkEnvelope(review),envelopeSite);for(const name of ["Recursive.envelope","Recursive.wide","Recursive.left","Recursive.right","Recursive.grow","Recursive.emptyRecord","Recursive.wordMax","Recursive.signedMin"])assert.ok(review.declarations.some(d=>d.source.declaration===name));for(const edit of [r=>{r.declarations.pop();},r=>{r.declarations.find(d=>d.source.declaration==="Recursive.envelope").source.declaration="Recursive.tree";},r=>{r.types.pop();}])
	{const bad=structuredClone(review);edit(bad);assert.notEqual(reviewedContractDifference(review,bad),null);}
});
test("both original public callers and setup remain unchanged and all ABI/mode traces exercise cycle rejection and recovery",()=>{
	const inputs={client: {perl: readFileSync(new URL("./fixtures/structured-types/recursive-perl-package.pl",import.meta.url))},setup: readFileSync(new URL("./fixtures/structured-types/recursive-perl-fixture.pl",import.meta.url)),bounds: {perl: readFileSync(new URL("./fixtures/candidate-recursive-envelope/boundary.pl",import.meta.url))}};for(const route of perlEnvelopeRoutes)for(const client of [old.records[route].originals.first,old.records[route].originals.second,old.records[route].fresh])
	{
		assert.equal(perlEnvelopeClient(client,inputs).observations.length,8);assert.deepEqual(client.installs.map(i=>[i.configuration,i.mode]),perlProofConfigs.flatMap(c=>perlProofModes.map(m=>[c,m])));for(const row of client.installs)
		{assert.deepEqual([row.caller,row.setup,row.probe],[inputs.client.perl,inputs.setup,inputs.bounds.perl].map(sha256));assert.equal(row.cold.result.checks,row.configuration.endsWith("-unthreaded")?212:213);assert.deepEqual([row.cold.boundary.empty,row.cold.boundary.nested,row.cold.boundary.cycle,row.cold.boundary.recovered],[0,12,"rejected",0]);}
	}
});
test("repaired inputs allow only the measured shared C-family helper change and its dependency",()=>{
	const original=perlEnvelopeContracts().sources,changed=repairedPacketSources(original);assert.equal(hash(changed),perlEnvelopeRepairedFiles);assert.equal(Object.keys(changed).length,Object.keys(original).length+1);for(const [name,sha]of Object.entries(original))if(name!=="tests/helpers/copied-fixture-install.mjs")assert.equal(changed[name],sha);assert.match(perlEnvelopeCodeTree,/^[a-f0-9]{64}$/u);
});
test("the producer requires a fresh hosted immutable checkout, captures actual full metadata and retains failed-build diagnostics",()=>{
	const source=readFileSync(new URL("../scripts/run-repaired-perl-envelope.mjs",import.meta.url),"utf8"),workflow=readFileSync(new URL("../.github/workflows/repaired-perl-envelope.yml",import.meta.url),"utf8");assert.ok(source.includes('assert.equal(process.env.GITHUB_ACTIONS,"true"'));assert.ok(source.includes('join(process.env.GITHUB_WORKSPACE,"candidate")'));assert.ok(source.includes('cache: {policy: "off",directory: null}'));assert.ok(source.indexOf('await save(join(dir,"data.json"),data)')<source.indexOf('const opened=await openStockPerlEnvelope'));assert.ok(source.includes('join(dir,"failure.json")'));assert.ok(source.includes('assert.equal(roots.size,8)'));assert.match(workflow,/CANDIDATE: f3376a057d6bef9e0a88ea157d7e21c4245dfcf9/u);assert.ok(workflow.includes("ci/vo1224-repaired-perl-envelope/"));assert.equal((workflow.match(/if: \$\{\{ always\(\) \}\}/gu)??[]).length,2);
});
