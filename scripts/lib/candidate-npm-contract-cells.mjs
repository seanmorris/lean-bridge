/** @file Credit only the two independently exercised npm contract shapes on the exact release. */
import assert from "node:assert/strict";
import { sha256 } from "../../src/capsule/node.mjs";
import { corpusCandidate } from "./candidate-npm-corpus.mjs";
import { npmContractProfiles } from "./candidate-npm-contracts.mjs";
import { npmContractVerifier } from "./candidate-npm-contract-origin.mjs";

const sources={
	"host-null": ["94e07dd2918baab5ae14f16c883dafe5121f22489124bff1a8652f1f108195db","1c9cac1a126d29244c1a6f490531e22f51a631e3c8da5a7fdbd722f97ac5af70","95aeb4683634f8f34950794cc7c0dfd57cbdba23c36354ff5a4ca4705a1e7abe"]
	, "optional-parameter": ["c69e3c5fd3935c844d940d6fe0bc30d18ef660c25a4093d1d070314960e30fc3","8589f4dc7f1c8897e5597717b517bf9dc614ddf45e925980fbc06a174ae3b243","fbaf99069bcc31856b65f5e7946f28de30d75fe312abe47c4b3e3d8e1eb6a79f"]
};
const hash=h=>assert.match(h,/^[a-f0-9]{64}$/u),positive=n=>Number.isSafeInteger(n) && n>0;

/**
 * Validate each selected original and every route before recording any cells.
 * Type declarations or browser-engine counts alone never qualify an extra cell.
 *
 * @param exact - Current accepted candidate row map.
 * @param ledger - Reviewed VO pins.
 * @param read - Original compact receipt reader.
 */
export function addNpmContractCells(exact,ledger,read)
{
	const pending=new Map(),uploads=new Set();
	for(const [suite,pin] of Object.entries(ledger.npmContracts??{}))
	{
		assert.ok(Object.hasOwn(sources,suite));const nullable=suite==="host-null",[test,js,ts]=sources[suite];
		const raw=read("npm-"+suite),r=JSON.parse(raw),h=r.hosted;
		assert.equal(sha256(raw),pin.sha256);assert.equal(ledger.candidate,corpusCandidate);
		assert.deepEqual([r.schemaVersion,r.scope,r.candidate,r.verifier,r.suite,r.test,r.caller],[1,"installed-npm-"+suite,corpusCandidate,npmContractVerifier,suite,test,js]);
		assert.deepEqual([h.run,h.job,h.attempt,h.upload,h.digest],[pin.run,pin.job,1,pin.upload,pin.digest]);
		assert.ok([h.run,h.job,h.upload,h.bytes,pin.voComment].every(positive) && h.bytes<=100*1024**2);
		assert.match(h.digest,/^sha256:[a-f0-9]{64}$/u);assert.ok(["failure","success"].includes(h.conclusion) && !uploads.has(h.upload));uploads.add(h.upload);
		hash(r.log);hash(r.comparison);
		assert.deepEqual(Object.keys(r.originals).sort(),nullable ? ["first","second"] : ["ordinary","reviewed"]);
		for(const o of Object.values(r.originals))
		{
			hash(o.tap);hash(o.report);if(!nullable) hash(o.verified);
		}
		if(!nullable) assert.equal(r.checker,"f525aa8c212fab95c41736386a2616f6f6b6b9d332a0566e1c2313cc3f4f7f9f");
		assert.deepEqual(r.routes.map(v=>v.path),["ordinary-source","reviewed-ir"]);
		const [a,b]=r.routes;assert.notEqual(a.component,b.component);assert.notEqual(a.receipt,b.receipt);
		for(const k of ["runtime","runtimeIdentity","core"]) assert.equal(a[k],b[k]);
		for(const row of r.routes)
		{
			const t=row.typed;
			for(const k of ["receipt","component","runtime","binding","sourceTree","ir","declarations","wasm","core","runtimeIdentity"]) hash(row[k]);
			assert.deepEqual([t.component,t.runtime,t.receiptSha256,t.declarationsSha256,t.sourceSha256],[row.component,row.runtime,row.receipt,row.declarations,ts]);
			hash(t.compilerSha256);hash(t.emittedSha256);assert.match(t.node,/^v22\.\d+\.\d+$/u);assert.match(t.tsc,/^Version \d+\.\d+\.\d+$/u);
			assert.deepEqual(row.positions,nullable ? ["parameter","result","field","callback-parameter","callback-result"] : ["signature"]);
			if(nullable)
			{
				assert.deepEqual(row.result,{checks: 39,rejections: 17,positions: 5,nestedOptionDistinct: true});
				assert.deepEqual(t.result,{positions: 5,nestedOptionDistinct: true,calls: 2,invalid: 6,recovered: 17});
				assert.deepEqual(Object.keys(row.browsers).sort(),["chromium","firefox","webkit"]);for(const v of Object.values(row.browsers)) assert.match(v,/^\d+\.\d+/u);
			}
			else
			{
				hash(row.browser);assert.deepEqual(row.result,{checks: 27,rejections: 7});assert.deepEqual(t.result,{defaults: 7,invalid: 5,recovered: 11});
			}
			for(const profile of npmContractProfiles) for(const p of row.positions)
			{
				const id=[profile,suite,row.path,p].join("/");assert.ok(!exact.has(id) && !pending.has(id));
				pending.set(id,{evidence: "npm-"+suite,voComment: pin.voComment});
			}
		}
	}
	for(const [k,v] of pending) exact.set(k,v);return pending.size;
}
