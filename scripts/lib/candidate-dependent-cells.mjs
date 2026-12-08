/** @file Qualify only the direct Fin signature on each actually installed host and authoring route. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {dependentBrowsers,dependentOutcome,dependentPaths,engines} from "./candidate-dependent-contract.mjs";
import {dependentVerifier} from "./candidate-dependent-origin.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {fiveProducers} from "./candidate-five-origin.mjs";
import {specializedNode,specializationShapes} from "./candidate-specialization.mjs";

/**
 * Verify receipt identity, the live earlier-argument contract, local caller results and
 * hosted browser phases. Neither repeat builds nor different engines multiply a cell.
 *
 * @param exact - Previously accepted candidate positions.
 * @param ledger - Accepted immutable receipt and VO pins.
 * @param read - Compact record reader.
 * @param specialized - Check closed generic applications, not value-dependent Fin arguments.
 */
export function addDependentSignatureCells(exact,ledger,read,specialized=false)
{
	const pin=specialized?ledger.npmSpecializations:ledger.npmDirectDependent;if(!pin) return 0;
	const name=specialized?"npm-specializations":"npm-direct-dependent",raw=read(name),r=JSON.parse(raw),hash=x=>assert.match(x,/^[a-f0-9]{64}$/u);
	const producer=specialized?fiveProducers[name]:{verifier: dependentVerifier,run: 48094575898,job: 147577076238};
	const expected=specialized?specializedNode:dependentOutcome,shapes=specialized?specializationShapes:["dependent"];
	assert.equal(raw.toString(),canonicalJson(r));assert.equal(sha256(raw),pin.sha256);assert.ok(Number.isSafeInteger(pin.voComment) && pin.voComment>0);
	assert.deepEqual([ledger.candidate,r.candidate,r.verifier,r.scope,r.schemaVersion],[corpusCandidate,corpusCandidate,producer.verifier,"installed-"+name,1]);
	const h=r.hosted;assert.deepEqual([h.run,h.job,h.attempt,h.upload,h.digest,h.conclusion],[producer.run,producer.job,1,pin.upload,pin.digest,"success"]);
	assert.ok(Number.isSafeInteger(h.upload) && h.upload>0 && Number.isSafeInteger(h.bytes) && h.bytes>0 && h.bytes<=100*1024**2);assert.match(h.digest,/^sha256:[a-f0-9]{64}$/u);
	hash(r.log);if(specialized) assert.equal(r.log,"a72f9fa0b145c25b9f4574da8669d99043729cdfc544e15f3c3cfc1bd04e16ca");
	assert.equal(r.comparison,specialized?"f126f0854484aa06331e2f2e78ce3d87323ee1ca1ada81aa9c3f1a7b773928c5":"7abc92b38c76ac9c5507f7792fdc9b9672bd1b51a5762bbc636ff631e87b5be8");
	assert.equal(sha256(canonicalJson(r.sources)),specialized?"b3ac682955db22236d382cb2b5d5db9d4b39c9b7e120eda0ff8121a410666841":"c0446b5fad0d795d624d7f297318032af59bf79aadba87374e3d55865ca2e325");
	assert.deepEqual(r.rows.map(x=>x.route),dependentPaths);const keys=[];
	for(const [i,row] of r.rows.entries())
	{
		assert.deepEqual(row.positions,["signature"]);
		if(specialized)
		{
			assert.deepEqual(row.contract.shapes,shapes);assert.equal(sha256(canonicalJson(row.contract)),"a4a852e689a8e4343cf0c17bd2df313e13e11d2fc67bdc4a875fb6ee0c776f9b");
			assert.equal(row.nodeSource,"6d831b6de128f5f694bcad735a0c361162fa1af3767e646bd9994366ac1aeba8");
		}
		else assert.deepEqual(row.contract,{export: "lean:DependentSignatures.dependent",position: "signature",boundParameter: 0,finParameter: 1,names: i===0?["arg0","arg1"]:["bound","value"]});
		for(const k of ["ir","binding","receipt","sourceTree","wasm","core","component","runtime","runtimeIdentity","declarations"]) hash(row[k]);
		assert.equal(row.source,specialized?"17f19cf95fc82758438d19e405c922af03f482609524d26e2150cd1178f07eeb":"f686ea074e88f4e53d9d8657a16aa7d9580b40223da7aa4420e19a950da77f77");
		const n=row.node,t=row.typed;assert.deepEqual(n.observation,expected);assert.equal(n.relocated,true);hash(n.runner);assert.match(n.node,/^v22\.\d+\.\d+$/u);
		assert.deepEqual([t.node,t.component,t.runtime,t.receiptSha256,t.declarationsSha256,t.result],[n.node,row.component,row.runtime,row.receipt,row.declarations,expected]);
		assert.equal(t.sourceSha256,specialized?"c30064c50ed0ad484c855152ca6adbb985c8075b24e673386d89d34ac7b1175c":"c59fb5f8633ba30ebeacba6fe366d7ca2acabc62c4251adb0db7b701cb356b56");assert.match(t.tsc,/^Version \d+\.\d+\.\d+$/u);hash(t.compilerSha256);hash(t.emittedSha256);
		assert.deepEqual(Object.keys(row.browsers).sort(),[...dependentBrowsers].sort());
		for(const [profile,b] of Object.entries(row.browsers))
		{
			hash(b.digest);assert.equal(b.phases,{"browser-javascript": 9,"browser-react": 30,"browser-worker": 12}[profile]);
			assert.deepEqual(Object.keys(b.engines).sort(),engines);for(const version of Object.values(b.engines)) assert.match(version,/^\d+(?:\.\d+)+$/u);
		}
		for(const profile of ["node-javascript","node-typescript",...dependentBrowsers]) for(const shape of shapes) keys.push([profile,shape,row.route,"signature"].join("/"));
	}
	const [a,b]=r.rows;for(const k of ["sourceTree","component","receipt"]) assert.notEqual(a[k],b[k],k);
	for(const k of ["runtime","runtimeIdentity","core"]) assert.equal(a[k],b[k],k);
	assert.equal(new Set(keys).size,specialized?30:10);assert.ok(keys.every(key=>!exact.has(key)));for(const key of keys) exact.set(key,{evidence: name,voComment: pin.voComment});return keys.length;
}
