/** @file Two Python iterator signatures, regardless of ABI, clean build, checks or number of subprocesses. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {checkImmediateObservation,immediatePythonLane as lane,immediateWheelUploads,passes,pythonFloors,routes} from "./candidate-python-immediate-replay.mjs";
const hash=x=>sha256(canonicalJson(x)),hex=x=>assert.match(x,/^[0-9a-f]{64}$/u),keys=(o,ks)=>assert.deepEqual(Object.keys(o).sort(),[...ks].sort());
/**
 * Validate the installed evidence for Python synchronous iterators.
 *
 * @param r - Recorded package and application evidence for Python synchronous iterators.
 */
export function immediatePythonKeys(r)
{
	const h=r.hosted;
	assert.deepEqual([r.schemaVersion,r.scope,r.candidate,r.verifier,h.run,h.job,h.attempt],[1,"installed-python-immediate",corpusCandidate,lane.verifier,lane.run,lane.job,1]);
	hex(r.log);assert.equal(hash(r.inputs),"19888ccaca6c21bdfe307b7b4c9a037119173d75c6fd3625bd63255c7ed48da3");
	keys(h.uploads,immediateWheelUploads);assert.equal(new Set(Object.values(h.uploads).map(x=>x.upload)).size,5);
	for(const [k,u] of Object.entries(h.uploads))
	{assert.ok(Number.isSafeInteger(u.upload)&&u.upload>0&&Number.isSafeInteger(u.bytes)&&u.bytes>0&&u.bytes<=(k==="control"?16:220)*2**20);assert.match(u.digest,/^sha256:[a-f0-9]{64}$/u);}
	keys(r.tools,Object.keys(pythonFloors));keys(r.floors,Object.keys(pythonFloors));assert.notEqual(r.tools["311"].binary,r.tools["312"].binary);
	const floors={};for(const [floor,version] of Object.entries(pythonFloors))
	{
		const {facts,installs,builds}=r.floors[floor],tool=r.tools[floor];assert.equal(tool.version,version);hex(tool.binary);keys(facts,routes);keys(installs,routes);
		assert.deepEqual(builds.map(b=>b.pass),passes);
		floors[floor]=builds.map(b=>{hex(b.tap);assert.deepEqual([b.facts,b.installs],[hash(facts),hash(installs)]);return {pass: b.pass,tap: b.tap,facts,installs};});
		for(const route of routes)
		{
			const p=facts[route];[p.tree,p.elaboration,p.review,p.receipt].forEach(hex);
			checkImmediateObservation(installs[route],p,version);keys(p.sites,["numbers","checked","units"]);
			for(const [f,n,z,e] of [["numbers","next","finish","BaseIO"],["checked","checkedNext","finish","EIO"],["units","nextUnit","writes","IO"]])
				assert.deepEqual(p.sites[f],{effect: e,protocol: {open: "Counting."+f,next: "Counting."+n,close: "Counting."+z}});
			keys(p.packs,["component","runtime"]);for(const [role,k] of Object.entries(p.packs))
			{
				const app=role==="component",module=app?"lean_counting":"lean_bridge_host_runtime",tag=app?"cp"+floor+"-cp"+floor+"-linux_x86_64":"py3-none-linux_x86_64";
				assert.equal(k.name,module.replaceAll("_","-"));assert.equal(k.artifact.path,"archives/"+module+"-"+k.version+"-"+tag+".whl");assert.ok(k.artifact.bytes>0);
				[k.record,k.runtime,k.artifact.sha256,...Object.values(k.payload)].forEach(hex);assert.ok(Object.hasOwn(k.payload,module+"/__init__.py"));
				if(app)
				{assert.equal(k.version,"1.0.0");assert.equal(k.payload[module+"/binding-ir.json"],p.review);assert.equal(k.payload[module+"/elaboration.json"],p.elaboration);}
			}
			assert.equal(p.packs.component.runtime,p.packs.runtime.runtime);
		}
		assert.equal(facts.ordinary.tree,"efc6137afd783f187887f4654984999966f9086634aa4e1d26fe617fa38d28ab");
		assert.notEqual(facts.ordinary.tree,facts.reviewed.tree);assert.notEqual(facts.ordinary.receipt,facts.reviewed.receipt);
		assert.equal(facts.ordinary.review,facts.reviewed.review);assert.deepEqual(facts.ordinary.packs.runtime,facts.reviewed.packs.runtime);
	}
	assert.equal(r.comparison,hash({schemaVersion: 1,candidate: corpusCandidate,verifier: lane.verifier,inputs: r.inputs,tools: r.tools,floors}));
	return ["ordinary-source","reviewed-ir"].map(route=>"python/iterator/"+route+"/signature");
}
/**
 * Register verified positions for Python synchronous iterators.
 *
 * @param exact - Map from qualified matrix positions to their evidence.
 * @param ledger - Candidate ledger with the accepted receipt and upload identities.
 * @param read - Read the original receipt bytes by name.
 */
export function addImmediatePythonCells(exact,ledger,read)
{
	const pin=ledger.pythonImmediate;if(!pin)return 0;assert.equal(ledger.candidate,corpusCandidate);const name="python-immediate",b=read(name),r=JSON.parse(b);
	assert.equal(b.toString(),canonicalJson(r));assert.equal(pin.sha256,"3a973db4d8023548e0295bff227eaf7ed501fe973f8b6a7c5f3bb639de52609b");assert.equal(sha256(b),pin.sha256);
	assert.deepEqual([pin.hosted,pin.log,pin.comparison,pin.voComment],[r.hosted,r.log,r.comparison,6300]);
	const keys=immediatePythonKeys(r);for(const k of keys)assert.ok(!exact.has(k),k);for(const k of keys)exact.set(k,{evidence: name,voComment: pin.voComment});return keys.length;
}
