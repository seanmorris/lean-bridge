/** @file Qualify exactly the direct Envelope.tree field, with two producer installations and a fresh one. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {addPinnedSuiteCells} from "./candidate-pinned-suite-cells.mjs";
import {envelopeHosts,envelopePins,envelopeSite} from "./candidate-recursive-envelope.mjs";
import {checkEnvelopeClients,compareEnvelopePasses} from "./candidate-envelope-replay.mjs";
const hash=v=>sha256(canonicalJson(v)),routes=["ordinary-source","reviewed-ir"],passes=["first","second"];
const producer="a2a4ff68a17610eaf4191b85b39765b8d8ea5f80",comparison="69a9c04fa11d531066ea87256f03157a992a6a2252be9a540e74c28b898cf6bf";
const observed=[
	[16331182545,209409809,"612fe3ff32b4b4bdb4c91ae72ee102b7d4872aa1ccb82ebf3d140aacce1ba446","be63a602a11c4bda9dc0cec0a627d8558c568f06584d6a4940daae1df0240bbd"]
	, [16332541420,210031259,"76fcbb6daa09ba394e80e29adf969d7d1ceef1b287459bc1a788057833fd2a3f","24f774f6bd67c422411d0c1ef34485a1609c88d4695c498f2d5d01dc69941a0b"]];
export const envelopeVerification={
	run: 48400590648,job: 148648887092,artifact: 16331468816,bytes: 14496
	, zip: "sha256:6b796d22045a9a3633f98acdb4163403c3f6a38bc5768f2fc624b7e096031434"
	, log: "ea2b2bed0b86292c22350fe831db81eb87285b67cd155f87a6a60df197e870bd"};
export const envelopeReceiptHash="5626023c0b653cbb2adc2215990834419dceb2c729e6799ce847ab9e5fedf0d3";
/**
 * Derive recursive Envelope field positions from the retained installation.
 *
 * @param r - Installation evidence for the selected release.
 */
export function envelopeReceiptKeys(r)
{
	assert.deepEqual([r.schemaVersion,r.scope,r.candidate,r.producer,r.hosted,r.log,r.comparison],[
		1,"installed-recursive-envelope-field",corpusCandidate,producer
		, {run: 48395529271,job: 148630762218,attempt: 1}
		, "2aec5c7a6904957c4878275511b0b207a777cb8b1b3eef62072c01c81b8acdf7"
		, comparison]);
	assert.deepEqual(Object.keys(r.records).sort(),routes);
	const inputs={client: {},bounds: {}},bounds={},groups={},keys=[],receipts=new Set();
	for(const [h,{app,bound}] of Object.entries(envelopeHosts))
	{
		const read=(folder,name)=>readFileSync(new URL("../../tests/fixtures/"+folder+"/"+name,import.meta.url));
		inputs.client[h]=read("structured-types",app);inputs.bounds[h]=read("candidate-recursive-envelope",bound);bounds[h]=sha256(inputs.bounds[h]);
	}
	for(const [i,route] of routes.entries())
	{
		const {group,release,packages,upload,originals,fresh}=r.records[route],[id,bytes,zip,semantic]=observed[i];
		assert.deepEqual(upload,{id,bytes,digest: "sha256:"+zip});assert.deepEqual(Object.keys(originals).sort(),passes);
		assert.deepEqual([group.route,group.verifier,group.candidate,hash(group.sources),group.bounds,group.tools],[route,producer,corpusCandidate,envelopePins.sources,bounds,r.freshTools]);
		assert.equal(release.sourceTree,envelopePins.trees[route]);assert.deepEqual(release.contract.sites,envelopeSite);assert.match(release.contract.symbol,/_lean$/u);
		for(const h of [release.sourceTree,release.binding,release.model,release.receipt])assert.match(h,/^[a-f0-9]{64}$/u);
		receipts.add(release.receipt);const targets=["nuget","php-native"];
		for(const o of [release.archives,packages])assert.deepEqual(Object.keys(o).sort(),targets);
		for(const t of targets)
		{
			const [a]=release.archives[t];assert.equal(release.archives[t].length,1);
			assert.ok(Number.isSafeInteger(a.bytes)&&a.bytes>0);assert.equal(a.sha256,packages[t].archive);
		}
		const php=packages["php-native"].composer;
		assert.deepEqual([php.binding,php.model,php.tree,php.receipt,php.artifact],[release.binding,release.model,release.sourceTree,release.receipt,release.archives["php-native"][0]]);
		assert.equal(packages.nuget.runtime,packages["php-native"].runtime);
		const trials=passes.map(pass=>({trial: {route,pass,release,clients: originals[pass]},observations: checkEnvelopeClients(route,originals[pass],inputs,group.tools,packages)}));
		compareEnvelopePasses(group,[semantic,semantic],trials);assert.deepEqual(checkEnvelopeClients(route,fresh,inputs,r.freshTools,packages),trials[0].observations);
		groups[route]=hash(group);for(const h of Object.keys(envelopeHosts))keys.push([h,"recursive",route,"field"].join("/"));
	}
	assert.equal(hash(groups),comparison);assert.equal(receipts.size,2);return keys;
}
/**
 * Register the installed Envelope fields on both author routes.
 *
 * @param exact - Installed observations indexed by matrix position.
 * @param ledger - Accepted candidate receipts and their digests.
 * @param read - Read a retained input by name.
 */
export function addEnvelopeCells(exact,ledger,read)
{
	if(ledger.recursiveEnvelope)assert.deepEqual(ledger.recursiveEnvelope.verification,envelopeVerification);
	return addPinnedSuiteCells(exact,ledger,read,{accepted: {"recursive-envelope": ["recursiveEnvelope",envelopeReceiptHash]},prefix: "",keys: envelopeReceiptKeys});
}
