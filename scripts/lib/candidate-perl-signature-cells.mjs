/** @file Recheck the two clean release builds per author route before qualifying any Perl signature. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {optionalParameterReview} from "../../tests/helpers/optional-parameter-fixture.mjs";
import {optionalParameterComponentFactKeys} from "../../tests/helpers/optional-parameter-packages.mjs";
import {dependentFinReviewedIr} from "../../tests/helpers/managed-dependent-fin.mjs";
import {reviewedNativeSpecializationIr} from "../../tests/helpers/reviewed-native-specialization-fixture.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {directFinRoutes as routes} from "./candidate-direct-fin.mjs";
import {liveRefinements} from "./candidate-managed-dependent.mjs";
import {composerDeclarations} from "./candidate-composer-signatures.mjs";
import {checkPerlInstallBindings} from "./candidate-perl-install-bindings.mjs";
import {perlSignatureObserved,perlSignaturePins,perlSignatureSpec} from "./candidate-perl-signatures.mjs";
import {perlSignatureProducer} from "./candidate-perl-signature-replay.mjs";
import {addPinnedSuiteCells} from "./candidate-pinned-suite-cells.mjs";

const digest=v=>assert.match(v,/^[0-9a-f]{64}$/u);
const positive=n=>assert.ok(Number.isSafeInteger(n)&&n>0);
const hash=v=>sha256(canonicalJson(v));
const keys=(obj,want)=>assert.deepEqual(Object.keys(obj).sort(),[...want].sort());
const shapes={defaults: ["optional-parameter"],dependent: ["dependent"],specializations: ["generic","implicit","instance"]};
const reviewFor={defaults: optionalParameterReview,dependent: dependentFinReviewedIr,specializations: reviewedNativeSpecializationIr};
const fixture=p=>readFileSync(new URL("../../tests/fixtures/"+p,import.meta.url));
const roles=["component","runtime"];

/**
 * Check the Perl release tree, archive contents and public contract for a signature suite.
 *
 * @param id - Signature suite selected by the ledger.
 * @param rel - Release metadata for this author route.
 * @param tree - Expected source tree digest.
 * @param p - Pinned package inputs for this suite.
 * @param contract - Expected public binding contract.
 */
function checkRelease(id,rel,tree,p,contract)
{
	assert.equal(rel.sourceTree,tree);
	for(const v of [rel.receipt,rel.model,rel.binding])digest(v);
	keys(rel.archives,roles);
	for(const role of roles)
	{
		const a=rel.archives[role],pkg=p[role];positive(a.bytes);
		assert.equal(a.path,"archives/"+pkg.name+"-"+pkg.version+".tar.gz");
		assert.equal(a.sha256,pkg.archive);
	}
	if(id!=="defaults")
	{assert.deepEqual(rel.contract,contract);return;}
	const c=rel.contract;keys(c,optionalParameterComponentFactKeys);
	assert.equal(c.declarations,contract);assert.equal(c.authenticatedDefaults,contract);
	for(const k of Object.keys(c).filter(k=>k.endsWith("Sha256")))digest(c[k]);
	assert.deepEqual([c.modelSha256,c.bindingIrSha256,c.bindingIrFileSha256,c.componentReceiptSha256],
		[rel.model,rel.binding,p.component.binding,p.component.native]);
}
/**
 * Validate the installed evidence for Perl callable signatures.
 *
 * @param r - Recorded package and application evidence for Perl callable signatures.
 * @param id - Signature suite selected by the ledger.
 */
export function perlSignatureKeys(r,id)
{
	const s=perlSignatureSpec(id),pins=perlSignaturePins[id],{run,job,verifier}=perlSignatureProducer;
	assert.deepEqual([r.suite,r.schemaVersion,r.scope,r.candidate,r.verifier],[id,1,"installed-cpan-signatures",corpusCandidate,verifier]);
	assert.deepEqual([r.hosted.run,r.hosted.job,r.hosted.attempt],[run,job,1]);digest(r.log);
	const bound="candidate-perl-signatures/"+id+".pl",inputs={client: {perl: fixture(s.client)},bounds: {perl: fixture(bound)}};
	const review=reviewFor[id]();assert.equal(hash(review),pins.reviewSha);
	const declarations=composerDeclarations(id,review);
	const contract=id==="defaults"?review.declarations.length:id==="dependent"?liveRefinements:declarations;
	keys(r.routes,routes);keys(r.hosted.uploads,routes);
	const groups={},ids=new Set(),originals=new Set(),receipts=new Set(),components=new Set();
	for(const route of routes)
	{
		const a=r.hosted.uploads[route];positive(a.id);positive(a.bytes);assert.ok(a.bytes<=240*2**20);
		assert.match(a.digest,/^sha256:[a-f0-9]{64}$/u);ids.add(a.id);
		const {group: g,packages: p,trials}=r.routes[route];groups[route]=hash(g);
		assert.deepEqual([g.route,g.candidate,g.verifier,hash(g.sources),g.bounds],[route,corpusCandidate,verifier,pins.sources,{perl: sha256(inputs.bounds.perl)}]);
		assert.equal(g.sources["tests/fixtures/"+s.client],sha256(inputs.client.perl));
		assert.equal(g.sources["verifier:"+bound],sha256(inputs.bounds.perl));
		keys(g.tools,["executables"]);keys(p,["component","runtime","interpreters"]);
		const c=p.component,rt=p.runtime;
		assert.deepEqual([c.name,c.version,rt.name],[s.module.replaceAll("::","-"),s.settings.cpan.version,"LeanBridge-Runtime"]);
		assert.match(rt.version,/^0\.002\d{78}1$/u);assert.deepEqual(rt.requires,[]);
		assert.deepEqual(c.requires,[{ecosystem: "cpan",name: rt.name,version: rt.version}]);
		assert.deepEqual([c.runtime,c.bindingRuntime],[rt.runtime,rt.bindingRuntime]);
		for(const pkg of [c,rt])for(const k of ["archive","manifest","fileSet","runtime","bindingRuntime"])digest(pkg[k]);
		for(const k of ["module","xs","binding","native"])digest(c[k]);
		keys(trials,["first","second"]);const pair=[];
		for(const pass of ["first","second"])
		{
			const t=trials[pass],rel=t.release;assert.deepEqual([t.pass,t.route],[pass,route]);keys(t.clients,["perl"]);
			checkRelease(id,rel,pins.trees[route],p,contract);receipts.add(rel.receipt);components.add(c.archive);
			const client=t.clients.perl,observation=perlSignatureObserved(id,inputs,"perl",client);
			checkPerlInstallBindings(client,p,g.tools.executables);
			const original=hash(t);originals.add(original);pair.push({original,semantic: hash({release: rel,observations: {perl: observation}})});
		}
		assert.deepEqual(g.trials,pair);assert.equal(pair[0].semantic,pair[1].semantic);
	}
	assert.deepEqual([ids.size,originals.size,receipts.size,components.size],[2,4,2,2]);assert.equal(r.comparison,hash(groups));
	return shapes[id].flatMap(s=>routes.map(route=>["perl",s,route,"signature"].join("/")));
}
const accepted={
	defaults: ["cpanDefaultsSignature","38a6b2ea3ea8b47cc1d334d4210fba41520f45063b48ea955b049a52d4550f48"]
	, dependent: ["cpanDependentSignature","0af717ebd656c10c6bda8b4cbe28b3ab829232272a69d29a7f12f0a30f059202"]
	, specializations: ["cpanFiniteSignatures","e5960a2011f81023391312af2a11c1f8b88691e9e0bfad097defe4332daf201d"]
};
/**
 * Register verified positions for Perl callable signatures.
 *
 * @param exact - Map from qualified matrix positions to their evidence.
 * @param ledger - Candidate ledger with the accepted receipt and upload identities.
 * @param read - Read the original receipt bytes by name.
 */
export function addPerlSignatureCells(exact,ledger,read)
{
	return addPinnedSuiteCells(exact,ledger,read,{accepted,prefix: "cpan-",keys: perlSignatureKeys});
}
