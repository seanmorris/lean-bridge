/** @file Bind both CPAN Tariff distributions to their source, independent builds, and original installed callers. */
import assert from "node:assert/strict";
import {withoutEvidenceFields} from "./evidence-comparison.mjs";
import {readFile} from "node:fs/promises";
import {sha256} from "../../src/capsule/node.mjs";
import {successorPerlTariffPositions} from "./successor-perl-tariff.mjs";
import {assertCheckedRecordPerlIdentity} from "../../tests/helpers/checked-record-perl-install.mjs";
import {checkCpanResolution} from "./successor-perl-corpus.mjs";
import {checkTariffRuntime,perlTariffModule,tariffHash} from "./candidate-perl-tariff.mjs";
/** Load the authenticated earlier four-ABI/two-mode contract without granting it any repaired credit. */
export async function perlTariffControl()
{
	const b=await readFile(new URL("../../docs/evidence/successor-c601940/perl-tariff-hosted.json",import.meta.url));
	assert.equal(sha256(b),"036e6155c2f59ba58259f91349dec6a0762473401c984edfa7f1943d38a3f752");
	const r=JSON.parse(b);assert.equal(successorPerlTariffPositions(r).length,24);return r;
}
/**
 * Check four independent compiler invocations before considering any CPAN install traces.
 *
 * @param captures - Actual physical source and output paths (hashed), plus compiler options and artifacts.
 * @param facts - Authenticated contents of the real handoffs, one per pass and author route.
 */
export function checkPerlTariffBuilds(captures,facts)
{
	assert.deepEqual(facts.first,facts.second);
	const order=["first","second"].flatMap(pass=>["ordinary","reviewed"].map(route=>[pass,route]));
	assert.deepEqual(captures.map(c=>[c.pass,c.route]),order);const roots=new Set();
	for(const c of captures)
	{
		for(const p of [c.author,c.output])
		{assert.match(p,/^[a-f0-9]{64}$/u);assert.ok(!roots.has(p),"reused CPAN build directory");roots.add(p);}
		const f=facts[c.pass][c.route];assert.deepEqual(c.identity,f.identity);
		assert.deepEqual([c.targets,c.cache,c.receipt,c.component,c.runtime],[["cpan"],{policy: "off",directory: null},f.receipt,f.packages.component.archive,f.packages.runtime.archive]);
	}
	return [...roots];
}
/**
 * Compare real application observations across independently installed hosts. Only host ABI fields and the
 * hash of that host's XS installation receipt are host-specific; ownership and rejection results must agree.
 *
 * @param local - Fresh component-only CPAN installation and calls from the selected interpreter.
 * @param row - Authenticated primary observations for its configuration and forced mode.
 * @param packages - The original two distributions.
 * @param receipt - Verified package-set identity.
 */
export function compareTariffInstall(local,row,packages,receipt)
{
	const {configuration,mode}=row;
	assert.deepEqual([local.receipt,local.configuration,local.mode,local.caller],[receipt,configuration,mode,row.caller]);
	assert.equal(local.interpreter.configuration,configuration);assertCheckedRecordPerlIdentity(configuration,local.interpreter.identity);
	checkTariffRuntime(local.observed,local.interpreter.identity);checkTariffRuntime(row.cold,row.interpreter.identity);
	assert.deepEqual(row.cold,row.relocated);
	assert.equal(tariffHash(local.observed),local.relocated,"independent execution after relocation");
	const business=r=>{
		const fields=withoutEvidenceFields(r.fields,"version","arch","threads","installReceiptSha256");
		return {...r,fields};
	};
	assert.deepEqual(business(local.observed),business(row.cold));
	checkCpanResolution(local.resolution,packages,perlTariffModule,local.tools);
	for(const p of packages)
	{
		const trace=local.traces[p.role];assert.deepEqual([trace.archive,trace.operation],[p.artifacts[0].sha256,mode==="build-xs"?"generated-xs-only":"prebuilt-xs"]);
		assert.match(trace.receipt,/^[a-f0-9]{64}$/u);assert.match(trace.trace,/^[a-f0-9]{64}$/u);
	}
	assert.match(local.interpreter.executableSha256,/^[a-f0-9]{64}$/u);assert.match(local.files,/^[a-f0-9]{64}$/u);
}
/**
 * Reconstruct the authenticated comparison from individual executions. The second host must
 * agree with both builds on every application result, not just on the selected XS operation.
 *
 * @param r - The repaired primary release plus the 16 independently installed applications.
 */
export async function repairedTariffPositions(r)
{
	const positions=successorPerlTariffPositions(r,true),prior=await perlTariffControl();
	assert.deepEqual([r.hosted.run,r.hosted.job],[49024854729,150794872435]);
	assert.equal(r.log,"dce48ffa714503018f93d869f30f306e29e7c869aa590346801d5c954f53dc93");
	assert.deepEqual(r.hosted.uploads,{
		control: {upload: 16638269135,bytes: 257678,digest: "sha256:fe22888947032430b792c9c634d140ef61b498e48947eb4e61ae687b916ea5c9"}
		, "first-ordinary": {upload: 16639300720,bytes: 54633086,digest: "sha256:1d0975efb2fc43058e91132fe6a1c3ee842d240f92e56a0131b60b1b2a079bd8"}
		, "first-reviewed": {upload: 16639375641,bytes: 54635926,digest: "sha256:d7625a7c6fb3c449d334c290ed346b0a1daf9da7634b21cae867a7a88a860e65"}
	});
	assert.deepEqual(positions,successorPerlTariffPositions(prior));
	assert.deepEqual(r.facts,prior.facts,"author trees, ownership model, archive and package-set identities");
	const facts={first: r.facts,second: r.facts},installs={first: {ordinary: [],reviewed: []},second: {ordinary: [],reviewed: []}},seen=new Set(),interpreters=new Map();
	checkPerlTariffBuilds(r.captures,facts);
	for(const x of r.observations)
	{
		const {pass,route,configuration,mode,files,traces,resolution}=x,caller=r.clients["tariff-fields.pl"];
		const id=[route,configuration,mode].join("/"),local=r.independent[id];
		assert.ok(local,id);seen.add(id);assertCheckedRecordPerlIdentity(configuration,x.identity);
		const row={configuration,mode,files,traces,resolution,caller,interpreter: {configuration,identity: x.identity,executableSha256: x.interpreter},cold: x.observed,relocated: x.observed};
		assert.equal(tariffHash(x.observed),x.execution,id);assert.equal(tariffHash(row),x.report,id);
		compareTariffInstall(local,row,r.resolver.packages[route],r.facts[route].receipt);
		if(interpreters.has(configuration))assert.equal(interpreters.get(configuration),local.interpreter.executableSha256);
		else interpreters.set(configuration,local.interpreter.executableSha256);
		installs[pass][route].push(x.report);
	}
	assert.deepEqual(Object.keys(r.independent).sort(),[...seen].sort());
	assert.deepEqual([seen.size,new Set(interpreters.values()).size],[16,4]);
	const {candidate,verifier,clients,captures}=r;
	assert.equal(tariffHash({candidate,verifier,clients,facts,installs,captures}),r.comparison);
	return positions;
}
