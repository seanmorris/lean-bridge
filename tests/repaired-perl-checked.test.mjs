/** @file Keep the two Perl checked-callback contracts separate across both authors, four ABIs and both install modes. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {perlCheckedOriginal,perlCheckedKinds,perlCheckedRoutes} from "../scripts/lib/perl-checked-original.mjs";
import {perlCheckedContracts,perlCheckedContractsHash,perlCheckedReview} from "../scripts/lib/perl-checked-contract.mjs";
import {perlCheckedCallbackSites} from "../scripts/lib/candidate-perl-callback-sites.mjs";
import {perlCallbackOutcome,perlCallbackInstallKeys} from "../scripts/lib/candidate-perl-checked-callbacks.mjs";
import {perlProofConfigs,perlProofModes} from "../scripts/lib/candidate-perl-proof.mjs";
import {reviewedContractDifference} from "../src/analyze/reviewed-source.mjs";
test("both compact callback contracts reproduce the complete independently verified original authority",()=>{
	const specs=perlCheckedContracts();assert.equal(sha256(canonicalJson({schemaVersion: 1,product: "226b7fe8db2bfef130b0587bcfabd9b218e1f759",suites: specs})),perlCheckedContractsHash);for(const kind of perlCheckedKinds)
	{
		const old=perlCheckedOriginal(kind),s=specs[kind];for(const key of ["authors","inputs","callers","contract","coverage"])assert.deepEqual(s[key],old[key]);for(const route of perlCheckedRoutes)
		{assert.deepEqual(s.releases[route].original,old.trials[0].packs[route]);assert.equal(s.releases[route].receipt,old.trials[0].packs[route].receipt);assert.notEqual(s.authors.ordinary.tree,s.authors.reviewed.tree);assert.notEqual(s.releases.ordinary.model,s.releases.reviewed.model);}
	}
});
test("Fin proves bounded fields and callback arguments, not host-produced callback replies",()=>{
	const s=perlCheckedContracts().fin,review=perlCheckedReview("fin"),caller=readFileSync(new URL("./fixtures/callback-fin-consumers/perl.pl",import.meta.url));assert.equal(sha256(caller),s.callers.perl);assert.deepEqual(perlCheckedCallbackSites("fin",review,caller),s.coverage);assert.deepEqual(Object.keys(s.coverage.sites).sort(),["callback-parameter","field"]);assert.equal(s.coverage.sites.field.bound,5);assert.deepEqual(s.coverage.sites["callback-parameter"].bounds,[10,5]);assert.ok(!review.declarations.some(d=>d.id==="lean:ReviewedCallbacks.three"));
});
test("Subtype callbacks and their enclosing positive result preserve the independent constructor choices",()=>{
	const s=perlCheckedContracts().subtype,review=perlCheckedReview("subtype"),caller=readFileSync(new URL("./fixtures/callback-subtype-consumers/perl.pl",import.meta.url));assert.equal(sha256(caller),s.callers.perl);assert.deepEqual(perlCheckedCallbackSites("subtype",review,caller),s.coverage);assert.deepEqual(Object.keys(s.coverage.sites).sort(),["callback-parameter","callback-result","result"]);assert.notEqual(reviewedContractDifference(review,perlCheckedReview("fin")),null);
});
test("the two independently restored reviews reject lost refinements and omitted public exports",()=>{
	for(const kind of perlCheckedKinds)
	{
		const good=perlCheckedReview(kind),bad=structuredClone(good);bad.declarations.pop();assert.notEqual(reviewedContractDifference(good,bad),null);const changed=structuredClone(good),callback=changed.types.find(t=>t.kind==="callback");assert.ok(callback.source.extensions["lean-lang.org/refinements"]);callback.source.extensions={};assert.notEqual(reviewedContractDifference(good,changed),null);
	}
});
test("both original callers require all four threaded/version variants and both XS delivery modes",()=>{
	assert.equal(perlCallbackInstallKeys().length,8);assert.deepEqual(perlCallbackInstallKeys(),perlProofConfigs.flatMap(c=>perlProofModes.map(m=>c+"/"+m)));for(const kind of perlCheckedKinds)
	{
		const old=perlCheckedOriginal(kind);for(const route of perlCheckedRoutes)
		{
			const rows=old.trials[0].packs[route].observed;assert.deepEqual(rows.map(r=>r.configuration+"/"+r.mode),perlCallbackInstallKeys());for(const row of rows)perlCallbackOutcome(kind,row.outcome);assert.equal(new Set(rows.map(r=>r.interpreter)).size,4);
		}
	}assert.throws(()=>perlCallbackOutcome("fin",{schemaVersion: 1,checks: 34,calls: 5,rejected: 6}));assert.throws(()=>perlCallbackOutcome("subtype",{schemaVersion: 1,checks: 31,calls: 5,rejected: 5}));
});
