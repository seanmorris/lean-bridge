/** @file Grant only the installed Zend worker positions, once for each author route. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {zendWorkerCallerPins} from "./candidate-zend-worker-archive.mjs";
import {zendWorkerOutputs} from "./candidate-zend-worker-deploy.mjs";
const hex=h=>assert.match(h,/^[0-9a-f]{64}$/u),routes=["ordinary","reviewed"],runtime="@lean-bridge/runtime";
/**
 * Validate the installed evidence for PHP-Wasm worker positions.
 *
 * @param r - Recorded package and application evidence for PHP-Wasm worker positions.
 */
export function zendWorkerKeys(r)
{
	assert.deepEqual([r.schemaVersion,r.scope,r.candidate,r.verifier,r.hosted.run,r.hosted.job,r.hosted.attempt],
		[1,"installed-zend-worker-pair",corpusCandidate,"403e6791656aed7d1ce25cff8721821aba223a97",48324889526,148377163382,1]);
	hex(r.comparison);hex(r.log);assert.deepEqual(Object.keys(r.hosted.uploads).sort(),["control","first","second"]);
	assert.equal(new Set(Object.values(r.hosted.uploads).map(u=>u.upload)).size,3);
	for(const u of Object.values(r.hosted.uploads))
	{assert.ok(Number.isSafeInteger(u.upload)&&u.upload>0&&Number.isSafeInteger(u.bytes)&&u.bytes>0&&u.bytes<32*2**20);assert.match(u.digest,/^sha256:[a-f0-9]{64}$/u);}
	assert.deepEqual(Object.keys(r.taps).sort(),["first","second"]);Object.values(r.taps).forEach(hex);
	for(const [n,h] of Object.entries(zendWorkerCallerPins(p=>readFileSync(new URL("../../"+p,import.meta.url)))))assert.equal(r.sources["tests/fixtures/php-wasm-task-owner/"+n],h);
	assert.deepEqual(Object.keys(r.archives).sort(),["ordinary","peer","reviewed"]);assert.deepEqual(Object.keys(r.applications).sort(),routes);
	const {ordinary,reviewed,peer}=r.archives;assert.equal(new Set([ordinary.runtime,reviewed.runtime,peer.runtime]).size,1);
	assert.notEqual(ordinary.identity,peer.identity);assert.notEqual(ordinary.tree,reviewed.tree);assert.equal(ordinary.ir,reviewed.ir);
	assert.equal(ordinary.review,null);assert.equal(peer.review,null);assert.equal(reviewed.review,ordinary.ir);
	for(const p of Object.values(r.archives))
	{
		for(const key of ["receipt","tree","config","hosts","ir","compiler","binding","identity","runtime","core"])hex(p[key]);
		assert.deepEqual([p.sites.sameBox.id,p.sites.sameBox.mode,p.sites.relay.id,p.sites.relay.mode,p.sites.checked.effect,p.sites.checked.errors,p.sites.either.errors,p.sites.openCursor.mode],
			["lean:Workshop.sameBox","value","lean:Workshop.relay","promise","EIO",["error:EIO.Workshop.checked"],[],"async-iterator"]);
		assert.deepEqual(p.sites.openCursor.protocol,{open: "Workshop.openCursor",next: "Workshop.pull",close: "Workshop.close"});
	}
	const direct={"@example/php-sidekick": "1.0.0","@example/php-workshop": "1.0.0"},cp={"example/php-sidekick": "1.0.0","example/php-workshop": "1.0.0"};
	for(const {installed: {npm,composer},runs} of Object.values(r.applications))
	{
		assert.deepEqual(runs,{installed: zendWorkerOutputs,relocated: zendWorkerOutputs});assert.deepEqual(npm.direct,direct);assert.deepEqual(composer.direct,cp);
		assert.deepEqual(Object.keys(npm.packages).sort(),[...Object.keys(direct),runtime]);
		assert.deepEqual(Object.keys(composer.packages).sort(),["brick/math",...Object.keys(cp)]);
		assert.equal(composer.packages["brick/math"].shasum,"e20e8331979e666b341940339c75f2fb0e9244ea");
		const version="0.0.0-task1.r"+ordinary.runtime;
		for(const [name,p] of Object.entries(npm.packages))
		{
			hex(p.archive);hex(p.files);assert.match(p.integrity,/^sha512-[A-Za-z0-9+/]{86}==$/u);
			assert.deepEqual([p.version,p.dependencies],name===runtime?[version,{}]:["1.0.0",{[runtime]: version}]);
		}
	}
	const installs=routes.map(k=>r.applications[k].installed.npm.packages);
	for(const n of [runtime,"@example/php-sidekick"])assert.deepEqual(installs[0][n],installs[1][n]);
	assert.notEqual(installs[0]["@example/php-workshop"].archive,installs[1]["@example/php-workshop"].archive);
	return ["ordinary-source","reviewed-ir"].flatMap(s=>[
		...["parameter","result","callback-parameter","callback-result"].map(k=>"php-wasm/host-object/"+s+"/"+k)
		, ...["io","eio","declared-error","task","cancellation","async-iterator"].map(k=>"php-wasm/"+k+"/"+s+"/signature")]);
}
/**
 * Register verified positions for PHP-Wasm worker positions.
 *
 * @param exact - Map from qualified matrix positions to their evidence.
 * @param ledger - Candidate ledger with the accepted receipt and upload identities.
 * @param read - Read the original receipt bytes by name.
 */
export function addZendWorkerCells(exact,ledger,read)
{
	const p=ledger.zendWorkers;if(!p)return 0;
	const name="zend-workers",b=read(name),r=JSON.parse(b);
	assert.equal(ledger.candidate,corpusCandidate);assert.equal(b.toString(),canonicalJson(r));assert.equal(p.sha256,"e3c9b8ac504aaabb75957859a63838693cb14b109683506cd91ea50a59519043");
	assert.equal(sha256(b),p.sha256);assert.deepEqual([r.hosted,r.comparison,r.log],[p.hosted,p.comparison,p.log]);assert.ok(Number.isSafeInteger(p.voComment)&&p.voComment>0);
	const keys=zendWorkerKeys(r);for(const k of keys)assert.ok(!exact.has(k),k);for(const k of keys)exact.set(k,{evidence: name,voComment: p.voComment});return keys.length;
}
