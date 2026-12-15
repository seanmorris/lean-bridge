/** @file Reconstruct the compact CPAN receipt against the authority of the terminal producer, not its own claims. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {envelopeSite} from "./candidate-recursive-envelope.mjs";
import {perlEnvelopePins} from "./candidate-perl-envelope.mjs";
import {perlEnvelopeClient} from "./candidate-perl-envelope-clients.mjs";
import {perlEnvelopeOrigin,perlEnvelopeSpec} from "./candidate-perl-envelope-replay.mjs";
import {checkPerlInstallBindings} from "./candidate-perl-install-bindings.mjs";
import {addPinnedSuiteCells} from "./candidate-pinned-suite-cells.mjs";
import {envelopeReinstallReceipt,envelopeReinstallVerification} from "./candidate-perl-envelope-origin.mjs";

const hash=v=>sha256(canonicalJson(v)),digest=v=>assert.match(v,/^[0-9a-f]{64}$/u);
const routes=perlEnvelopeSpec.groups,passes=["first","second"];
const read=p=>readFileSync(new URL("../../tests/fixtures/"+p,import.meta.url));
const caller="structured-types/recursive-perl-package.pl",setup="structured-types/recursive-perl-fixture.pl";
const bound="candidate-recursive-envelope/boundary.pl";
// Both first-attempt uploads (IDs, sizes and digests), original terminal log and all four build observations.
export const perlEnvelopeProducerAuthority="748fb46a2158683cede3ded1950c9843ec4a28c6fec216cedd7be84c63e45597";

/**
 * Validate the original CPAN Envelope job identities.
 *
 * @param origin - Verified producer and upload identities.
 */
export function envelopeOriginAuthority(origin)
{
	const {builds,comparison,log,hosted}=origin,uploads={};
	for(const route of routes)
	{
		const {id,size_in_bytes: bytes,digest}=origin.uploads[route];uploads[route]={id,bytes,digest};
	}
	return hash({builds,comparison,log,hosted,uploads});
}

/**
 * Check the compact Envelope release and its runtime module.
 *
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param release - Producer record for the selected release.
 * @param packages - Packages supplied to the installed application.
 * @param runtimeModule - Runtime module required by this component.
 */
export function checkCompactPerlEnvelope(route,release,packages,runtimeModule)
{
	assert.ok(routes.includes(route));assert.equal(release.sourceTree,perlEnvelopePins.trees[route]);
	assert.deepEqual(release.contract.sites,envelopeSite);assert.match(release.contract.symbol,/^[A-Za-z_]\w*_lean$/u);
	for(const h of [release.binding,release.model,release.receipt,runtimeModule,packages.component.module,packages.component.xs])digest(h);
	assert.deepEqual(Object.keys(release.archives).sort(),["component","runtime"]);
	assert.deepEqual(Object.keys(packages).sort(),["component","interpreters","runtime"]);
	const {component,runtime}=packages;
	assert.deepEqual([component.name,component.version,runtime.name,runtime.requires],["LeanBridge-Recursive","0.001","LeanBridge-Runtime",[]]);
	assert.deepEqual(component.requires,[{ecosystem: "cpan",name: runtime.name,version: runtime.version}]);
	assert.notEqual(component.archive,runtime.archive);
	for(const k of ["runtime","bindingRuntime"])assert.equal(component[k],runtime[k]);
	for(const role of ["component","runtime"])
	{
		const a=release.archives[role],p=packages[role];
		assert.equal(a.path,"archives/"+p.name+"-"+p.version+".tar.gz");assert.equal(a.sha256,p.archive);
		assert.ok(Number.isSafeInteger(a.bytes)&&a.bytes>0);
		for(const h of [p.manifest,p.files,p.runtime,p.bindingRuntime,p.archive])digest(h);
	}
}

/**
 * Verify the complete Perl Envelope installation receipt.
 *
 * @param r - Installation evidence for the selected release.
 */
export function verifyPerlEnvelopeReceipt(r)
{
	assert.deepEqual([r.schemaVersion,r.scope,r.candidate,r.producer,r.hosted],
		[1,"installed-cpan-recursive-envelope-field",corpusCandidate,perlEnvelopeSpec.verifier,{...perlEnvelopeOrigin,attempt: 1}]);
	assert.deepEqual(Object.keys(r.records).sort(),routes);
	const inputs={client: {perl: read(caller)},setup: read(setup),bounds: {perl: read(bound)}};
	const builds={},uploads={},groups={},receipts=new Set();
	for(const route of routes)
	{
		const {upload,group,release,packages,originals,fresh,runtimeModule}=r.records[route];
		assert.deepEqual([group.candidate,group.verifier,group.route,hash(group.sources),group.bounds],
			[corpusCandidate,perlEnvelopeSpec.verifier,route,perlEnvelopePins.sources,{perl: sha256(inputs.bounds.perl)}]);
		assert.deepEqual([group.sources["tests/fixtures/"+caller],group.sources["tests/fixtures/"+setup],group.sources["verifier:boundary.pl"]],
			[sha256(inputs.client.perl),sha256(inputs.setup),sha256(inputs.bounds.perl)]);
		checkCompactPerlEnvelope(route,release,packages,runtimeModule);
		assert.deepEqual([runtimeModule,packages.component.module],["d5efe66811ce1c7b88fae2cbb31325f7546e80bd2d1e7801cc1071ff1db5aec6","59dcad5b38ff97888eac75faca895722886a36df1470101b98f3e2905a189e88"]);
		assert.deepEqual(group.tools.executables,packages.interpreters);assert.deepEqual(Object.keys(originals).sort(),passes);
		const trial=(pass,c,executables)=>{
			const observations={perl: perlEnvelopeClient(c,inputs)};
			checkPerlInstallBindings(c,{...packages,interpreters: executables},executables);
			for(const row of c.installs)assert.equal(row.cold.boundary.api,row.interpreter.identity.archname+"/LeanBridge/Recursive.pm");
			return {semantic: hash({release,observations}),original: hash({route,pass,release,clients: {perl: c}})};
		};
		const pair=passes.map(p=>trial(p,originals[p],group.tools.executables));assert.deepEqual(group.trials,pair);
		assert.notEqual(pair[0].original,pair[1].original);assert.equal(pair[0].semantic,pair[1].semantic);
		assert.equal(trial("fresh",fresh,r.interpreters).semantic,pair[0].semantic);
		groups[route]=hash(group);builds[route]=pair.map(t=>t.semantic);uploads[route]=upload;receipts.add(release.receipt);
	}
	assert.equal(receipts.size,2);assert.equal(hash(groups),r.comparison);
	assert.equal(hash({builds,uploads,comparison: r.comparison,log: r.log,hosted: r.hosted}),perlEnvelopeProducerAuthority,"original CPAN producer evidence mismatch");
	return routes.map(route=>["perl","recursive",route,"field"].join("/"));
}

/**
 * Register the verified Perl Envelope positions.
 *
 * @param exact - Installed observations indexed by matrix position.
 * @param ledger - Accepted candidate receipts and their digests.
 * @param readReceipt - Read the original receipt bytes by name.
 */
export function addPerlEnvelopeCells(exact,ledger,readReceipt)
{
	if(ledger.perlRecursiveEnvelope)assert.deepEqual(ledger.perlRecursiveEnvelope.verification,envelopeReinstallVerification);
	return addPinnedSuiteCells(exact,ledger,readReceipt,{accepted: {"perl-recursive-envelope": ["perlRecursiveEnvelope",envelopeReinstallReceipt]},prefix: "",keys: verifyPerlEnvelopeReceipt});
}
