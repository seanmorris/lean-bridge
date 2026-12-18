/** @file Count Perl callable and Ticket positions only after both release routes and all four ABIs verify. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {leasedClosureFieldReviewedIr} from "../../tests/helpers/owned-aggregate-fixture.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {perlProofConfigs,perlProofModes} from "./candidate-perl-proof.mjs";
import {perlTariffClientPins,perlTariffSites,tariffOptions} from "./candidate-perl-tariff.mjs";
const hex=h=>assert.match(h,/^[a-f0-9]{64}$/u),routes=["ordinary","reviewed"],passes=["first","second"];
const coordinates={ordinary: "17ac978ba3fc42921da838be3bf12921833a55d4acd040f9ddbb9df9b358b13b",reviewed: "c411bcc1be122abc6635358e36bed5f33aaa27193d9d4f3cc2f19e201aa4af71"};
/**
 * Validate the installed evidence for Perl Tariff callbacks and Ticket positions.
 *
 * @param r - Recorded package and application evidence for Perl Tariff callbacks and Ticket positions.
 */
export function perlTariffKeys(r)
{
	assert.deepEqual([r.schemaVersion,r.scope,r.candidate,r.verifier,r.hosted.run,r.hosted.job,r.hosted.attempt],[1,"installed-cpan-tariff",corpusCandidate,"04d252d24fd45aea33ef1247523b407c6b0b4e8d",48329192092,148392605689,1]);
	assert.deepEqual(r.clients,perlTariffClientPins);hex(r.comparison);hex(r.log);
	assert.deepEqual(Object.keys(r.hosted.uploads),["control",...passes.flatMap(p=>routes.map(a=>p+"-"+a))]);
	assert.equal(new Set(Object.values(r.hosted.uploads).map(a=>a.upload)).size,5);
	for(const [k,a] of Object.entries(r.hosted.uploads))
	{assert.ok(Number.isSafeInteger(a.upload)&&a.upload>0&&Number.isSafeInteger(a.bytes)&&a.bytes>0&&a.bytes<=(k==="control"?16:200)*2**20);assert.match(a.digest,/^sha256:[a-f0-9]{64}$/u);}
	return installedPerlTariffPositions(r);
}

/**
 * Derive installed positions from the ownership model and all 32 caller observations.
 *
 * @param r - Original compact receipt after the appropriate producer and uploads were authenticated.
 */
export function installedPerlTariffPositions(r)
{
	assert.deepEqual(r.clients,perlTariffClientPins);assert.deepEqual(Object.keys(r.facts),routes);
	const sites=perlTariffSites(leasedClosureFieldReviewedIr({staged: true,...tariffOptions}));
	for(const a of routes)
	{
		const f=r.facts[a];assert.equal(f.identity.tree,coordinates[a]);assert.equal(f.identity.lean,"3a003118d53fc5f9b71eaa3546ba77ac862299e2a6ee59e985cffc3dbd9ff8cc");
		assert.equal(f.identity.review,a==="ordinary"?null:"853fe63fb1e602f6f82acfb6cdf6787beecc4a564664f2ee7eb3191f9d9b7485");hex(f.identity.config);hex(f.receipt);
		assert.deepEqual(f.detail.sites,sites);for(const k of ["ir","model","loader"])hex(f.detail[k]);
		assert.deepEqual(Object.keys(f.packages),["component","runtime"]);for(const p of Object.values(f.packages))
		{hex(p.archive);hex(p.manifest);}
	}
	assert.notEqual(r.facts.ordinary.receipt,r.facts.reviewed.receipt);assert.notEqual(r.facts.ordinary.packages.component.archive,r.facts.reviewed.packages.component.archive);
	assert.deepEqual(r.facts.ordinary.packages.runtime,r.facts.reviewed.packages.runtime);
	const probes=new Map();let n=0;
	for(const pass of passes)for(const route of routes)for(const configuration of perlProofConfigs)for(const mode of perlProofModes)
	{
		const x=r.observations[n++];assert.deepEqual([x.pass,x.route,x.configuration,x.mode],[pass,route,configuration,mode]);for(const k of ["execution","interpreter","files","report"])hex(x[k]);
		if(probes.has(configuration))assert.equal(x.interpreter,probes.get(configuration));else probes.set(configuration,x.interpreter);
		assert.deepEqual(Object.keys(x.traces),["component","runtime"]);
		for(const [role,t] of Object.entries(x.traces))
		{assert.equal(t.archive,r.facts[route].packages[role].archive);assert.equal(t.operation,mode==="prebuilt-only"?"prebuilt-xs":"generated-xs-only");hex(t.receipt);hex(t.trace);}
	}
	assert.equal(r.observations.length,n);assert.equal(new Set(probes.values()).size,4);
	return ["ordinary-source","reviewed-ir"].flatMap(route=>Object.entries({
		callback: ["result","field","callback-parameter","callback-result"]
		, closure: ["parameter","field","callback-parameter","callback-result"]
		, resource: ["callback-parameter","callback-result"]
	}).flatMap(([shape,positions])=>positions.map(p=>["perl",shape,route,p].join("/"))));
}
/**
 * Register verified positions for Perl Tariff callbacks and Ticket positions.
 *
 * @param exact - Map from qualified matrix positions to their evidence.
 * @param ledger - Candidate ledger with the accepted receipt and upload identities.
 * @param read - Read the original receipt bytes by name.
 */
export function addPerlTariffCells(exact,ledger,read)
{
	const p=ledger.perlTariff;if(!p)return 0;
	const name="perl-tariff",b=read(name),r=JSON.parse(b);assert.equal(b.toString(),canonicalJson(r));assert.equal(ledger.candidate,corpusCandidate);
	assert.equal(p.sha256,"30b90c68f0043bb2c2260a0bf0cc01fae104bc7525ce73ed5ad1e7c21a1b0c68");assert.equal(sha256(b),p.sha256);
	assert.deepEqual([p.hosted,p.comparison,p.log],[r.hosted,r.comparison,r.log]);assert.ok(Number.isSafeInteger(p.voComment)&&p.voComment>0);
	const keys=perlTariffKeys(r);for(const k of keys)assert.ok(!exact.has(k),k);for(const k of keys)exact.set(k,{evidence: name,voComment: p.voComment});return keys.length;
}
