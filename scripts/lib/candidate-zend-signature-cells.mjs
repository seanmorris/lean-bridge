/** @file Count signature cases, not the number of times a browser launched or an installation was repeated. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {phpWasmDriverHashes} from "../../tests/helpers/type-corpus-php-wasm-evidence.mjs";
import {optionalParameterReview} from "../../tests/helpers/optional-parameter-fixture.mjs";
import {dependentFinReviewedIr} from "../../tests/helpers/managed-dependent-fin.mjs";
import {reviewedNativeSpecializationIr} from "../../tests/helpers/reviewed-native-specialization-fixture.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {directFinRoutes as routes} from "./candidate-direct-fin.mjs";
import {liveRefinements} from "./candidate-managed-dependent.mjs";
import {composerDeclarations,composerSignatures} from "./candidate-composer-signatures.mjs";
import {zendSignaturePins,zendSignatureSettings,zendSignatureHost as host} from "./candidate-zend-signatures.mjs";
import {zendProducerFor} from "./candidate-zend-signature-origin.mjs";
import {checkZendSignatureClientHashes} from "./candidate-zend-signature-replay.mjs";
import {addPinnedSuiteCells} from "./candidate-pinned-suite-cells.mjs";

const hash=x=>sha256(canonicalJson(x)),hex=v=>assert.match(v,/^[a-f0-9]{64}$/u),pos=n=>assert.ok(Number.isSafeInteger(n)&&n>0);
const shapes={defaults: ["optional-parameter"],dependent: ["dependent"],specializations: ["generic","implicit","instance"]};
const fixture=p=>readFileSync(new URL("../../tests/fixtures/"+p,import.meta.url));
/**
 * Validate the installed evidence for PHP-Wasm callable signatures.
 *
 * @param r - Recorded package and application evidence for PHP-Wasm callable signatures.
 * @param expected - Selected PHP-Wasm signature suite.
 * @param producer - Expected hosted build and verifier identities.
 */
export function zendSignatureKeys(r,expected,producer=zendProducerFor(expected))
{
	const id=expected;
	const client=id==="specializations"?"specialization-consumers/php-wasm.php":composerSignatures[id].client;
	const bound=(id==="dependent"?"candidate-php-signatures/":"candidate-zend-signatures/")+id+".php";
	const review={defaults: optionalParameterReview,dependent: dependentFinReviewedIr,specializations: reviewedNativeSpecializationIr}[id]();
	const contract=id==="dependent"?liveRefinements:composerDeclarations(id,review);
	return checkedZendPackageKeys(r,{
		id
		, producer
		, pins: zendSignaturePins[id]
		, settings: zendSignatureSettings(id)[host]
		, scope: "installed-php-wasm-signatures"
		, review
		, contract
		, clientKey: "tests/fixtures/"+client
		, boundKey: "verifier:"+bound
		, original: sha256(fixture(client))
		, boundary: sha256(fixture(bound))
		, positions: shapes[id].map(shape=>[shape,"signature"])});
}
/**
 * Validate both PHP-Wasm author routes and their installed clients before deriving positions.
 *
 * @param r - Retained comparison of installed packages and application runs.
 * @param policy - Independently selected suite contract.
 * @param policy.id - Name of the signature suite.
 * @param policy.scope - Required receipt scope.
 * @param policy.producer - Run, job and verifier identities.
 * @param policy.pins - Reviewed source and project digests.
 * @param policy.settings - Composer and npm coordinates.
 * @param policy.review - Independently reviewed binding declarations.
 * @param policy.contract - Required public package contract.
 * @param policy.original - Digest of the original PHP client.
 * @param policy.boundary - Digest of the separate boundary client.
 * @param policy.clientKey - Source key for the original caller.
 * @param policy.boundKey - Source key for the boundary caller.
 * @param policy.positions - Shape and position pairs covered on each route.
 * @param policy.checkPublic - Optional suite-specific declaration validator.
 * @param policy.checkClient - Validator for installed caller hashes.
 * @param policy.maxMiB - Maximum size of a single uploaded archive.
 */
export function checkedZendPackageKeys(r,{
	id
	, scope
	, producer
	, pins
	, settings
	, review
	, contract
	, original
	, boundary
	, clientKey
	, boundKey
	, positions
	, checkPublic,checkClient=checkZendSignatureClientHashes,maxMiB=128}){
	const {run,job,verifier}=producer,keys=[],groups={};assert.equal(hash(review),pins.reviewSha);
	assert.equal(r.suite,id);assert.deepEqual([r.schemaVersion,r.scope,r.candidate,r.verifier],[1,scope,corpusCandidate,verifier]);
	assert.deepEqual([r.hosted.run,r.hosted.job,r.hosted.attempt],[run,job,1]);hex(r.log);
	const roleKeys=["api","component","runtime"],uploads=[],originals=new Set(),receipts=new Set(),componentZips=new Set();
	assert.deepEqual(Object.keys(r.routes).sort(),routes);assert.deepEqual(Object.keys(r.hosted.uploads).sort(),routes);
	for(const route of routes)
	{
		const a=r.hosted.uploads[route];pos(a.id);pos(a.bytes);assert.ok(a.bytes<=maxMiB*2**20);assert.match(a.digest,/^sha256:[a-f0-9]{64}$/u);uploads.push(a.id);
		const {group: g,packages,trials}=r.routes[route],p=packages.zend;groups[route]=hash(g);
		assert.deepEqual([g.route,g.candidate,g.verifier,hash(g.sources),g.bounds],[route,corpusCandidate,verifier,pins.sources,{[host]: boundary}]);
		assert.equal(g.sources[clientKey],original);assert.equal(g.sources[boundKey],boundary);
		assert.deepEqual(p.tools,g.tools);assert.deepEqual(p.drivers,phpWasmDriverHashes);assert.equal(p.runtime,g.tools.runtime);assert.match(g.tools.node,/^v22\./u);
		for(const h of [g.tools.nodeSha,g.tools.chromium,g.tools.lock,p.api,p.component,p.loader,p.runtime,p.fileSet])hex(h);
		assert.deepEqual(p.coordinates,{api: settings.composer,component: settings.npm,runtime: {name: "@lean-bridge/php-wasm-copied-runtime",version: "0.0.0-copied1."+p.loader}});
		if(checkPublic)checkPublic(p.declarations);else assert.deepEqual([...p.declarations].sort(),review.declarations.map(d=>d.id).sort());
		for(const obj of [p.archives,p.locks,p.coordinates])assert.deepEqual(Object.keys(obj).sort(),roleKeys);
		for(const k of roleKeys)
		{hex(p.archives[k]);assert.match(p.locks[k],k==="api"?/^[a-f0-9]{40}$/u:/^sha512-[A-Za-z0-9+/]{86}==$/u);}
		const libs=Object.keys(p.libs).sort();assert.equal(libs.length,2);assert.match(libs[0],/^liblean_bridge_php_wasm_copied_[a-f0-9]{20}\.so$/u);
		for(const lib of Object.values(p.libs))
		{hex(lib.sha256);pos(lib.bytes);}
		assert.deepEqual(Object.keys(trials).sort(),["first","second"]);const pair=[];
		for(const pass of ["first","second"])
		{
			const t=trials[pass],rel=t.release;assert.deepEqual([t.route,t.pass,Object.keys(t.clients),rel.sourceTree],[route,pass,[host],pins.trees[route]]);
			for(const h of [rel.binding,rel.model,rel.receipt])hex(h);assert.ok(libs[1].startsWith("php8.4-lb_")&&libs[1].endsWith("_"+rel.binding.slice(0,16)+".so"));
			if(id==="defaults")
			{assert.equal(rel.contract.fields,contract);assert.deepEqual(Object.keys(rel.contract.records).sort(),["artifacts.json","binding-ir.json","generated.lean","metadata.json","model.json","php-wasm-component.json"]);Object.values(rel.contract.records).forEach(hex);assert.equal(rel.contract.records["model.json"],rel.model);}
			else assert.deepEqual(rel.contract,contract);
			assert.deepEqual(Object.keys(rel.archives).sort(),roleKeys);for(const k of roleKeys)
			{const a=rel.archives[k];pos(a.bytes);assert.equal(a.sha256,p.archives[k]);assert.match(a.path,/^packages\/php-wasm\/archives\/[a-z0-9._+-]+\.(?:zip|tgz)$/u);}
			receipts.add(rel.receipt);componentZips.add(p.archives.component);const obs=checkClient(id,[original,boundary],t.clients[host],p.archives);
			const trialHash=hash(t);originals.add(trialHash);pair.push({original: trialHash,semantic: hash({release: rel,observations: {[host]: obs}})});
		}
		assert.deepEqual(g.trials,pair);assert.equal(pair[0].semantic,pair[1].semantic);
		for(const [shape,position] of positions)keys.push([host,shape,route,position].join("/"));
	}
	assert.deepEqual([new Set(uploads).size,originals.size,receipts.size,componentZips.size],[2,4,2,2]);assert.equal(r.comparison,hash(groups));return keys;
	}
const accepted={
	defaults: ["zendDefaultsSignature","0fc35197d21266c73c59a082fdb060e3cb7e810c865692608175934a99591900"]
	, dependent: ["zendDependentSignature","ecbd91d3c8c071d729cdcd9f781a2b8724a1f8e67ea65375504e2080d2f76079"]
	, specializations: ["zendFiniteSignatures","10a794d90473e622b94ad11a9c93c22fc2d4bfd4a37ec440e4e0c903a872f23e"]
};
/**
 * Register verified positions for PHP-Wasm callable signatures.
 *
 * @param exact - Map from qualified matrix positions to their evidence.
 * @param ledger - Candidate ledger with the accepted receipt and upload identities.
 * @param read - Read the original receipt bytes by name.
 */
export function addZendSignatureCells(exact,ledger,read)
{
	return addPinnedSuiteCells(exact,ledger,read,{accepted,prefix: "zend-",keys: zendSignatureKeys});
}
