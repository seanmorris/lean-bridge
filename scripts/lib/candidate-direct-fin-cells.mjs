/** @file Admit precisely the two direct fixed-bound Fin positions per C-family author route. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {directFinCallers,directFinSources,directFinTrees,directFinRoutes} from "./candidate-direct-fin.mjs";
import {directFinVerifier} from "./candidate-direct-fin-replay.mjs";
import {directFinTrial} from "./candidate-direct-fin-trial.mjs";
const hash=v=>sha256(canonicalJson(v)),digest=v=>assert.match(v,/^[a-f0-9]{64}$/u);

/**
 * Never partially credit a route if either of its original installations is missing.
 *
 * @param exact - Map from qualified matrix positions to their evidence.
 * @param ledger - Candidate ledger with the accepted receipt and upload identities.
 * @param read - Read the original receipt bytes by name.
 */
export function addDirectFinCells(exact,ledger,read)
{
	const pin=ledger.directFin;if(!pin)return 0;
	const name="direct-fin",raw=read(name),r=JSON.parse(raw),c=r.comparison;
	assert.equal(raw.toString(),canonicalJson(r));assert.equal(sha256(raw),pin.receipt);
	assert.deepEqual([ledger.candidate,c.candidate,c.verifier,r.schemaVersion,r.scope],[corpusCandidate,corpusCandidate,directFinVerifier,1,"replayed-installed-direct-fin"]);
	for(const n of [pin.run,pin.job,pin.upload,pin.voComment,pin.bytes])assert.ok(Number.isSafeInteger(n)&&n>0);
	assert.ok(pin.bytes<=256*2**20);for(const key of ["zip","comparison","log"])digest(pin[key]);
	assert.deepEqual(r.hosted,{run: pin.run,job: pin.job,attempt: 1,artifact: pin.upload,zip: "sha256:"+pin.zip,bytes: pin.bytes});
	assert.equal(r.log,pin.log);assert.equal(hash(c),pin.comparison);assert.equal(hash(c.sources),directFinSources);
	assert.deepEqual(Object.keys(r.routes).sort(),directFinRoutes);assert.deepEqual(Object.keys(c.groups).sort(),directFinRoutes);
	const keys=[],archives=new Set(),receipts=new Set(),trials=new Set(),hosts=Object.keys(directFinCallers);
	for(const route of directFinRoutes)
	{
		const {release,packages,originals}=r.routes[route];assert.equal(release.sourceTree,directFinTrees[route]);receipts.add(release.receipt);
		for(const id of [release.receipt,release.model,release.binding])digest(id);
		assert.deepEqual(Object.keys(packages).sort(),hosts);assert.deepEqual(Object.keys(release.archives).sort(),hosts);
		for(const h of hosts)
		{
			const a=release.archives[h];assert.equal(a.path,"archives/native-fin-1.0.0-"+h+".tar.gz");digest(a.sha256);
			assert.ok(Number.isSafeInteger(a.bytes)&&a.bytes>0&&a.bytes<=pin.bytes);archives.add(a.sha256);
			for(const k of ["header","manifest","fileSet","runtime"])digest(packages[h][k]);
			for(const [p,f] of Object.entries(packages[h].libraries))
			{assert.match(p,/^lib\/[^/]+\.so(?:\.\d+)*$/u);digest(f.sha256);assert.ok(Number.isSafeInteger(f.bytes)&&f.bytes>0);}
			for(const pos of ["parameter","result"])keys.push(h+"/fin/"+route+"/"+pos);
		}
		assert.equal(originals.length,2);const group=originals.map((trial,i)=>directFinTrial(trial,route,["first","second"][i],release,packages));
		assert.deepEqual(group,c.groups[route]);assert.equal(group[0].semantic,group[1].semantic);
		assert.deepEqual(group.map(g=>g.original),pin.originals[route]);group.forEach(g=>trials.add(g.original));
	}
	assert.equal(archives.size,4);assert.equal(receipts.size,2);assert.equal(trials.size,4);
	for(const k of keys)assert.ok(!exact.has(k),k);
	for(const k of keys)exact.set(k,{evidence: name,voComment: pin.voComment});return keys.length;
}
