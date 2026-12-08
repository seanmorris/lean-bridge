/** @file Qualify only the direct Fin signature on each actually installed host and authoring route. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {dependentBrowsers,dependentOutcome,dependentPaths,engines} from "./candidate-dependent-contract.mjs";
import {dependentVerifier} from "./candidate-dependent-origin.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";

/**
 * Verify receipt identity, the live earlier-argument contract, local caller results and
 * hosted browser phases. Neither repeat builds nor different engines multiply a cell.
 *
 * @param exact - Previously accepted candidate positions.
 * @param ledger - Accepted immutable receipt and VO pins.
 * @param read - Compact record reader.
 */
export function addDependentSignatureCells(exact,ledger,read)
{
	const pin=ledger.npmDirectDependent;if(!pin) return 0;
	const name="npm-direct-dependent",raw=read(name),r=JSON.parse(raw),hash=x=>assert.match(x,/^[a-f0-9]{64}$/u);
	assert.equal(raw.toString(),canonicalJson(r));assert.equal(sha256(raw),pin.sha256);assert.ok(Number.isSafeInteger(pin.voComment) && pin.voComment>0);
	assert.deepEqual([ledger.candidate,r.candidate,r.verifier,r.scope,r.schemaVersion],[corpusCandidate,corpusCandidate,dependentVerifier,"installed-npm-direct-dependent",1]);
	const h=r.hosted;assert.deepEqual([h.run,h.job,h.attempt,h.upload,h.digest,h.conclusion],[48094575898,147577076238,1,pin.upload,pin.digest,"success"]);
	assert.ok(Number.isSafeInteger(h.upload) && h.upload>0 && Number.isSafeInteger(h.bytes) && h.bytes>0 && h.bytes<=100*1024**2);assert.match(h.digest,/^sha256:[a-f0-9]{64}$/u);
	hash(r.log);assert.equal(r.comparison,"7abc92b38c76ac9c5507f7792fdc9b9672bd1b51a5762bbc636ff631e87b5be8");
	assert.equal(sha256(canonicalJson(r.sources)),"c0446b5fad0d795d624d7f297318032af59bf79aadba87374e3d55865ca2e325");
	assert.deepEqual(r.rows.map(x=>x.route),dependentPaths);const keys=[];
	for(const [i,row] of r.rows.entries())
	{
		assert.deepEqual(row.positions,["signature"]);assert.deepEqual(row.contract,{export: "lean:DependentSignatures.dependent",position: "signature",boundParameter: 0,finParameter: 1,names: i===0?["arg0","arg1"]:["bound","value"]});
		for(const k of ["ir","binding","receipt","sourceTree","wasm","core","component","runtime","runtimeIdentity","declarations"]) hash(row[k]);
		assert.equal(row.source,"f686ea074e88f4e53d9d8657a16aa7d9580b40223da7aa4420e19a950da77f77");
		const n=row.node,t=row.typed;assert.deepEqual(n.observation,dependentOutcome);assert.equal(n.relocated,true);hash(n.runner);assert.match(n.node,/^v22\.\d+\.\d+$/u);
		assert.deepEqual([t.node,t.component,t.runtime,t.receiptSha256,t.declarationsSha256,t.result],[n.node,row.component,row.runtime,row.receipt,row.declarations,dependentOutcome]);
		assert.equal(t.sourceSha256,"c59fb5f8633ba30ebeacba6fe366d7ca2acabc62c4251adb0db7b701cb356b56");assert.match(t.tsc,/^Version \d+\.\d+\.\d+$/u);hash(t.compilerSha256);hash(t.emittedSha256);
		assert.deepEqual(Object.keys(row.browsers).sort(),[...dependentBrowsers].sort());
		for(const [profile,b] of Object.entries(row.browsers))
		{
			hash(b.digest);assert.equal(b.phases,{"browser-javascript": 9,"browser-react": 30,"browser-worker": 12}[profile]);
			assert.deepEqual(Object.keys(b.engines).sort(),engines);for(const version of Object.values(b.engines)) assert.match(version,/^\d+(?:\.\d+)+$/u);
		}
		for(const profile of ["node-javascript","node-typescript",...dependentBrowsers]) keys.push([profile,"dependent",row.route,"signature"].join("/"));
	}
	const [a,b]=r.rows;for(const k of ["sourceTree","component","receipt"]) assert.notEqual(a[k],b[k],k);
	for(const k of ["runtime","runtimeIdentity","core"]) assert.equal(a[k],b[k],k);
	assert.ok(keys.every(key=>!exact.has(key)));for(const key of keys) exact.set(key,{evidence: name,voComment: pin.voComment});return keys.length;
}
