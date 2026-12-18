/** @file Join only the declared wasm32 record members after every installed loading arrangement passes. */
import assert from "node:assert/strict";
import { canonicalJson,sha256 } from "../../src/capsule/node.mjs";
import { primitiveFields } from "../../tests/helpers/record-fixture.mjs";
import { phpWasmFieldOrigin as lane } from "./candidate-installed-origin.mjs";
import { corpusCandidate } from "./candidate-npm-corpus.mjs";

const fields=[...Object.values(primitiveFields),"array","record"],paths=["ordinary-source","reviewed-ir"];
const callers=[
	{strict: "e5de9ba26f06035b69f0ef011adbfd0e05d844c7df44cecfdfe3412beda11afc",weak: "10b7e75916c890f96aa93120bb084f6f29763cbc04ee7f529a0638885550c520"}
	, {strict: "e9515461eb8b0344feea27f7a6ade66646454aa4f2eb684c0fdf673401c2ea46",weak: "b121d1477ff2a24140f72bb70af1aaacf10479f0ae0103cf4c015706d0e947e6"}
];
const hash=h=>assert.match(h,/^[a-f0-9]{64}$/u),positive=n=>Number.isSafeInteger(n) && n>0;
/**
 * Do not multiply field coordinates by browser, loader, lexical mode or source-free reruns.
 *
 * @param exact - Previously qualified coordinates.
 * @param ledger - Candidate and selected original upload.
 * @param read - Immutable receipt bytes.
 */
export function addPhpWasmFieldCells(exact,ledger,read)
{
	const pin=ledger.phpWasmRecordFields;if(!pin) return 0;
	const raw=read(lane.only),r=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(r));assert.equal(sha256(raw),pin.sha256);
	assert.deepEqual([ledger.candidate,r.candidate,r.schemaVersion,r.scope,r.verifier,r.run,r.job,r.suite],[corpusCandidate,corpusCandidate,1,lane.scope,lane.verifier,lane.run,lane.job,lane.only]);
	const h=r.hosted;assert.deepEqual([h.upload,h.digest,h.attempt,h.conclusion],[pin.upload,pin.digest,1,"success"]);
	assert.ok(positive(pin.voComment) && positive(h.upload) && positive(h.bytes) && h.bytes<=lane.maxMiB*1024**2);assert.match(h.digest,/^sha256:[a-f0-9]{64}$/u);
	assert.equal(r.test,"d9982da10ec9a47625b613e9c1d548146c2715c66e5a9c088743638d4aef3ee6");assert.equal(sha256(canonicalJson(r.sourceInputs)),"06136c105ea93892de043cb8049e26bed66ecad710ecb5704cf26b7da47a8167");
	hash(r.log);hash(r.comparison);assert.deepEqual(Object.keys(r.originals).sort(),["first","second"]);for(const p of Object.values(r.originals))
	{hash(p.report);hash(p.tap);}
	assert.deepEqual(Object.keys(r.drivers).sort(),["browser.mjs","driver.mjs","node.mjs"]);Object.values(r.drivers).forEach(hash);
	assert.deepEqual(Object.keys(r.tools).sort(),paths);assert.deepEqual(r.rows.map(v=>v.path),paths);
	const pending=[],components=new Set(),runtimes=new Set(),coordinate=p=>({name: p.name,ecosystem: p.ecosystem,version: p.version});
	for(const [i,v] of r.rows.entries())
	{
		assert.deepEqual(v.fields,fields);const f=v.installed,tools=r.tools[v.path];assert.deepEqual(Object.keys(tools).sort(),["PhpNode.mjs","PhpWeb.mjs","package.json"]);Object.values(tools).forEach(hash);
		for(const d of [v.receipt,v.model,v.binding,v.sourceTree,v.set,v.runtime,f.component,f.loader,f.observations,f.node,f.browser]) hash(d);
		assert.equal(f.driver,r.drivers["driver.mjs"]);assert.deepEqual(f.sources,callers[i]);assert.deepEqual(f.requests,{composer: "02210f9b9a9234dbed89d7eafa58371c8775d565f91a8e2aabb02b19f095b895",embedded: "07d3230e10a46049571881c2d964f05f30463cb9a6f9d1d7babe761ba2787731"});
		assert.match(f.browserVersion,/^\d+\.\d+\.\d+\.\d+$/u);assert.ok(positive(f.checks) && f.checks>190000);
		assert.deepEqual(v.calls,["node/embedded","node/composer","chromium/bundled"].flatMap(key=>["startup","lazy"].flatMap(l=>["weak","strict"].map(m=>[...key.split("/"),l,m,f.checks]))));
		assert.deepEqual(v.packages.map(p=>p.role),["api","runtime","component"]);const [api,rt,app]=v.packages;
		assert.deepEqual([api.name,rt.name,app.name,api.version,app.version],["lean-bridge-collections/wasm","@lean-bridge/php-wasm-copied-runtime","lean-bridge-collections-wasm","1.0.0","1.0.0"]);
		assert.deepEqual(api.requires,[coordinate(rt),coordinate(app)]);assert.deepEqual(app.requires,[coordinate(rt)]);assert.deepEqual(rt.requires,[]);
		for(const p of v.packages)
		{
			assert.deepEqual([p.target,p.profile,p.ecosystem,p.runtimeIdentity],["php-wasm","php-wasm-copied-v1",p.role==="api" ? "composer" : "npm",v.runtime]);assert.equal(p.artifacts.length,1);
			const [a]=p.artifacts;assert.match(a.path,/^packages\/php-wasm\/archives\/[\w.-]+\.(?:zip|tgz)$/u);assert.ok(positive(a.bytes));hash(a.sha256);
		}
		components.add(app.artifacts[0].sha256);runtimes.add(rt.artifacts[0].sha256);
		assert.equal(Object.keys(f.libraries).length,2);for(const id of Object.values(f.libraries))
		{assert.ok(positive(id.bytes));hash(id.sha256);}
		for(const shape of fields)
		{
			const id=["php-wasm",shape,v.path,"field"].join("/"),prior=exact.get(id);
			if(prior)
			{assert.ok(["array","string","nat"].includes(shape));assert.equal(prior.evidence,shape==="array" ? "php-wasm-compounds" : "php-wasm-structured-callables");}
			else pending.push(id);
		}
	}
	assert.equal(runtimes.size,1);assert.equal(components.size,2);for(const id of pending) exact.set(id,{evidence: lane.only,voComment: pin.voComment});return pending.length;
}
