/** @file Admit managed Ticket cases only where an original language caller used the matching installed package. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {exchangePrograms,exchangeTargets} from "./candidate-exchange-placements.mjs";

const name="managed-exchange",groups={dotnet: ["dotnet"],jvm: ["java","kotlin"],php: ["php-native"]},routes=["ordinary","reviewed"];
const released=["5ab18a59a1b7acea9e6618d23f4c2c4725cb789e825c00c5452f14524383d494","2e54c34c77975e10fa4b6c8682ff481cff198132610194fe3f2cdd6525c92ecd"];
const positions=["resource/parameter","resource/result","resource/callback-parameter","resource/callback-result","callback/result","callback/callback-parameter","callback/callback-result"];
const hash=v=>sha256(canonicalJson(v)),digest=v=>assert.match(v,/^[0-9a-f]{64}$/u);
/**
 * Join observed public calls to the immutable author and release bytes. Never credit the other
 * target in a multi-target archive, or mark an unexercised field because its type has the same name.
 *
 * @param exact - Admitted cells (unchanged if any part fails).
 * @param ledger - Candidate and independently recorded receipt pins.
 * @param read - Reader for compact replay receipts.
 */
export function addManagedExchangeCells(exact,ledger,read)
{
	const pin=ledger.managedExchange;if(!pin) return 0;
	const raw=read(name),r=JSON.parse(raw);
	assert.equal(raw.toString(),canonicalJson(r));assert.equal(sha256(raw),pin.sha256);assert.ok(Number.isSafeInteger(pin.voComment) && pin.voComment>0);
	assert.deepEqual([ledger.candidate,r.candidate,r.scope,r.schemaVersion,r.verifier,r.run,r.job,r.attempt,r.conclusion],[corpusCandidate,corpusCandidate,"installed-"+name,1,"422ac32add263467ba76fd40fdb853c7ad0f8961",48160815516,147812504134,1,"success"]);
	assert.deepEqual(r.unavailable,[]);assert.deepEqual(r.pins,pin.uploads);assert.equal(r.log,"4edbf1acdb4ced2985667e32fcdc22499c7b2b0c1a997aa33fb9b5b581e898dc");
	assert.equal(hash(r.pins),"f29e1659ebe9f78fd642191bf9311b9f3b546a663c6cca0b5493c8ea4b427c1d");
	assert.equal(hash(r.inputs),"957e34b079b3163fbfc8edb1b3f5a96dc9d5bd3b3ce1003c793f78d008b07476");
	assert.deepEqual(Object.keys(r.callers).sort(),Object.keys(groups));assert.deepEqual(Object.keys(r.packed).sort(),routes);
	assert.deepEqual(Object.keys(r.pins).sort(),["author","dotnet","jvm","ordinary","php","reviewed"]);
	assert.equal(new Set(Object.values(r.pins).map(a=>a.upload)).size,6);
	for(const p of Object.values(r.pins))
	{assert.match(p.digest,/^sha256:[a-f0-9]{64}$/u);assert.ok(Number.isSafeInteger(p.upload) && p.upload>0 && Number.isSafeInteger(p.bytes) && p.bytes>0);}
	assert.deepEqual(Object.keys(r.comparisons).sort(),["author","dotnet","jvm","php"]);for(const v of Object.values(r.comparisons)) digest(v);
	assert.equal(hash(r.comparisons),"0ad0b014fdcbdb098cfc3f36046b8dbec2d6033c141d4219aa00f0e1f2fb0ebf");
	const pending=new Map();
	for(const [i,route] of routes.entries())
	{
		const p=r.packed[route];assert.equal(p.route,route);assert.equal(hash(p),released[i]);
		for(const [group,hosts] of Object.entries(groups))
		{
			const row=r.callers[group],facts=row.facts[route];digest(row.tap);digest(row.reports[route]);
			assert.deepEqual(Object.keys(facts).sort(),hosts);assert.deepEqual(Object.keys(row.facts).sort(),routes);
			assert.deepEqual(Object.keys(row.reports).sort(),routes);
			for(const host of hosts)
			{
				const f=facts[host],pkg=p.packages[exchangeTargets[host]],expected=[...positions,...host==="dotnet"?["closure/field","closure/parameter"]:[]];
				assert.deepEqual([f.route,f.host,f.receipt,f.tree,f.archive,f.program],[route,host,p.receipt,p.tree,pkg.archive,r.inputs["tests/fixtures/"+exchangePrograms[host]]]);
				assert.deepEqual(f.positions,expected);assert.deepEqual([f.observations.baseline,f.observations.held,f.observations.closed],[1,9,0]);
				if(group==="jvm")
				{
					assert.deepEqual(f.observations.values,{forwarded: 42,afterFailure: 43,calls: 3,firstTicket: 43,secondTicket: 72});
					assert.equal(f.hostFacts.modules,"java.base@22.0.2");assert.equal(f.hostFacts.deployed["tariff-quotes-1.0.0.jar"],pkg.archive);digest(f.hostFacts.compiled);
				}
				else if(group==="php")
				{
					assert.deepEqual(f.observations.values,{forwarded: 42,after: 43,trace: [0,2,3],replies: [43,72]});
					assert.equal(f.hostFacts.php,"8.3.6");digest(f.hostFacts.interpreter);digest(f.hostFacts.lock);
				}
				else
				{assert.equal(f.observations.values,null);digest(f.hostFacts.compiled);digest(f.hostFacts.client);assert.equal(f.hostFacts.observer,r.inputs["tests/fixtures/structured-types/tariff-incoming-observer.cs"]);}
				for(const position of expected)
				{
					const [shape,site]=position.split("/"),key=[host,shape,i?"reviewed-ir":"ordinary-source",site].join("/");
					assert.ok(!exact.has(key) && !pending.has(key),key);pending.set(key,{evidence: name,voComment: pin.voComment});
				}
			}
		}
	}
	assert.equal(hash(r.callers),"91369cee8f6e0cac362640ec6b474913ea297245f267ec6acc96ba91d358b971");
	assert.equal(pending.size,60);for(const [k,v] of pending) exact.set(k,v);return pending.size;
}
