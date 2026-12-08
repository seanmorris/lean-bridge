/** @file Admit portable callbacks only when both exact author releases ran the same installed client. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {portableCheckedOrigin} from "./candidate-checked-replay-lanes.mjs";
import {finLanguages} from "./candidate-language-fin.mjs";
import {checkedCallbackCases} from "./candidate-npm-checked-positions.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {checkPortableCheckedObservations,portableChecked} from "./candidate-portable-checked.mjs";

/**
 * Match a cell to both repeated builds, the public client and its two installed locations.
 * The proof-bearing record additionally requires independent evidence of its erased field.
 *
 * @param exact - Other positions already counted.
 * @param ledger - The candidate evidence inventory.
 * @param read - Reader for authenticated compact receipts.
 */
export function addPortableCheckedCells(exact,ledger,read)
{
	const pending=new Map();
	for(const [suite,pin] of Object.entries(ledger.portableChecked??{}))
	{
		const policy=portableChecked[suite],s=checkedCallbackCases[suite],name="portable-"+suite;
		assert.ok(policy && s);const b=read(name),r=JSON.parse(b);
		assert.equal(b.toString(),canonicalJson(r));assert.equal(sha256(b),pin.sha256);assert.deepEqual(pin.uploads,r.uploads);
		assert.equal(pin.sha256,suite==="callback-checked-record"?"de699fa10cf7f76682a4e4c6f66c4ea143b62c9271836799dff7ab7354541df9":"37237d039c1103b79fad973c281c5a02b2f6450f14d49c8bf9262419f22fdadb");
		assert.ok(Number.isSafeInteger(pin.voComment) && pin.voComment>0);
		const origin=portableCheckedOrigin;
		assert.deepEqual([ledger.candidate,r.candidate,r.schemaVersion,r.scope,r.verifier,r.run,r.job,r.attempt,r.donorReview],[corpusCandidate,corpusCandidate,1,"installed-"+name,origin.verifier,origin.run,origin.job,1,policy.review]);
		assert.deepEqual(Object.keys(r.routes).sort(),["ordinary","reviewed"]);const {ordinary,reviewed}=r.routes;
		assert.ok(["success","failure"].includes(r.conclusion));assert.notEqual(ordinary.receipt,reviewed.receipt);assert.notEqual(ordinary.model,reviewed.model);
		for(const k of ["vendor","sourceSet","contract","tools"])assert.deepEqual(ordinary[k],reviewed[k]);
		const hosts=Object.keys(finLanguages),qualified=hosts.filter(h=>Object.hasOwn(ordinary.runs,h) && Object.hasOwn(reviewed.runs,h));
		assert.deepEqual(r.qualified,qualified);assert.ok(qualified.length);if(r.conclusion==="success")assert.deepEqual(qualified,hosts);
		for(const [route,path] of [["ordinary","ordinary-source"],["reviewed","reviewed-ir"]])
		{
			const row=r.routes[route],{contract}=row;
			assert.deepEqual([row.route,row.comparison,row.sourceTree,contract.shape,contract.constructor,contract.positions],[route,r.uploads[route].comparison,policy.trees[route],s.shape,s.module+"."+s.constructorName,["callback-parameter","callback-result"]]);
			assert.deepEqual(row.unavailable,hosts.filter(h=>!Object.hasOwn(row.runs,h)));
			const shapes=[s.shape];
			if(s.shape==="checked-record")
			{
				assert.deepEqual(row.proof,{record: "lean:"+s.module+".Interval",declaration: "lean:"+s.module+".callHost",constructor: contract.constructor,erased: "ordered",payload: ["lo","hi"],positions: contract.positions});shapes.push("proof");
			}
			else assert.equal(row.proof,undefined);
			for(const h of qualified)
			{
				const p=row.packages[h];assert.equal(p.target,finLanguages[h].target);assert.notEqual(p.archive,r.routes[route==="ordinary"?"reviewed":"ordinary"].packages[h].archive);
				for(const k of ["sourceTree","model","binding","runtime","contract"])assert.deepEqual(p[k],row[k]);
				const runs=h==="python"?row.runs.python:[row.runs[h]];
				if(h==="python")assert.deepEqual(runs.map(v=>[v.version,v.resolvedOffline,v.requires]),["3.11.18","3.12.16"].map(v=>[v,true,p.requires]));
				for(const x of runs)
				{
					assert.equal(x.archive,p.archive);checkPortableCheckedObservations(suite,h,x);
					if(h==="rust")
					{assert.equal(x.registry,row.vendor.archive);assert.equal(x.sourceRemoved,true);}
				}
				for(const shape of shapes)for(const position of contract.positions)
				{
					const key=[h,shape,path,position].join("/");assert.ok(!exact.has(key) && !pending.has(key),key);pending.set(key,{evidence: name,voComment: pin.voComment});
				}
			}
		}
	}
	for(const [k,v] of pending)exact.set(k,v);return pending.size;
}
