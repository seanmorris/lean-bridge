/** @file Keep the two Perl checked-callback contracts separate across both authors, four ABIs and both install modes. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {perlCheckedOriginal,perlCheckedKinds,perlCheckedRoutes} from "../scripts/lib/perl-checked-original.mjs";
import {perlCheckedContracts,perlCheckedContractsHash,perlCheckedReview} from "../scripts/lib/perl-checked-contract.mjs";
import {perlCheckedCallbackSites} from "../scripts/lib/candidate-perl-callback-sites.mjs";
import {perlCallbackOutcome,perlCallbackInstallKeys} from "../scripts/lib/candidate-perl-checked-callbacks.mjs";
import {checkPerlEvidenceModule,perlProofConfigs,perlProofModes,runVerifiedPerlInstall} from "../scripts/lib/candidate-perl-proof.mjs";
import {checkStockPerlCheckedObservation,stockPerlCheckedSpecs,stockPerlCheckedCallers} from "../scripts/lib/stock-perl-checked-program.mjs";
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
test("archived callback replay is explicit and never opens the install namespace to arbitrary modules",async()=>{
	for(const name of ["ReviewedCallbacks","CallbackSubtypes"])
	{
		const module="LeanBridge::"+name;assert.throws(()=>checkPerlEvidenceModule(module));checkPerlEvidenceModule(module,{archive: true});await assert.rejects(runVerifiedPerlInstall({},module,()=>assert.fail("default allowed archived module")),/Unexpected CPAN evidence module/);
	}
	for(const archive of [null,1,"true",{}])assert.throws(()=>checkPerlEvidenceModule("LeanBridge::ReviewedCallbacks",{archive}),/explicitly/);assert.throws(()=>checkPerlEvidenceModule("LeanBridge::NotEvidence",{archive: true}));await assert.rejects(runVerifiedPerlInstall({archiveReplay: null},"LeanBridge::ReviewedCallbacks",()=>assert.fail("non-boolean opt-in")),/explicitly/);checkPerlEvidenceModule("LeanBridge::DirectProofErasure");
});
test("in-process Perl observations reject foreign facades, native providers, executable and missing libraries",()=>{
	const prefix="/private/installed",command="/tools/perl",module="LeanBridge::ReviewedCallbacks",interpreter={executableSha256: "a".repeat(64)},names=["LeanBridge/ReviewedCallbacks.pm","LeanBridge/Runtime.pm"],paths=["auto/LeanBridge/ReviewedCallbacks/ReviewedCallbacks.so","auto/LeanBridge/Runtime/Runtime.so","LeanBridge/ReviewedCallbacks/native/libcomponent.so","LeanBridge/Runtime/libleanshared.so","LeanBridge/Runtime/liblean_bridge_native.so"].map(p=>"lib/perl5/"+p).sort(),files=Object.fromEntries([...names.map(n=>"lib/perl5/"+n),...paths].map((p,i)=>[p,{bytes: 1,sha256: sha256(String(i))}])),observed={schemaVersion: 1,executable: {path: command,sha256: interpreter.executableSha256},modules: Object.fromEntries(names.map(n=>[n,{path: prefix+"/lib/perl5/"+n,sha256: files["lib/perl5/"+n].sha256}])),native: paths.map(p=>({path: prefix+"/"+p,sha256: files[p].sha256}))},options={prefix,command,module,interpreter,files};
	checkStockPerlCheckedObservation(observed,options);for(const mutate of [v=>{v.executable.sha256="b".repeat(64);},v=>{v.native.pop();},v=>{v.native[0].path="/foreign/ReviewedCallbacks.so";},v=>{v.native[0].sha256="b".repeat(64);},v=>{v.modules[names[0]].path="/foreign/ReviewedCallbacks.pm";},v=>{v.modules[names[0]].sha256="b".repeat(64);},v=>{v.native.push(v.native[0]);}])
	{const bad=structuredClone(observed);mutate(bad);assert.throws(()=>checkStockPerlCheckedObservation(bad,options));}
	assert.deepEqual(stockPerlCheckedSpecs.fin.original,{calls: 5,checks: 31,rejected: 5,schemaVersion: 1});assert.deepEqual(stockPerlCheckedSpecs.subtype.original,{calls: 5,checks: 34,rejected: 6,schemaVersion: 1});
});
test("boundary and in-process observers are independently frozen, and the stock caller rejects successful-exit stderr",()=>{
	for(const kind of perlCheckedKinds)assert.equal(sha256(readFileSync(new URL("./fixtures/candidate-perl-checked/"+kind+"-boundary.pl",import.meta.url))),stockPerlCheckedCallers[kind]);assert.equal(sha256(readFileSync(new URL("./fixtures/candidate-perl-checked/observe.pl",import.meta.url))),stockPerlCheckedCallers.observer);const caller=readFileSync(new URL("../scripts/lib/stock-perl-checked-program.mjs",import.meta.url),"utf8");assert.ok(caller.includes('assert.equal(r.stderr,"")'));assert.ok(caller.includes('await assert.rejects(lstat(root),{code: "ENOENT"})'));assert.ok(caller.includes('archiveReplay: true'));
});
